import { deflateRawSync } from 'node:zlib';
import { describe, it, expect } from 'vitest';
import { sameOrigin } from '../src/server/http';
import {
  membershipState,
  membershipAllows,
  memberCanJoinClass,
  freezeRemaining,
  cashTotals,
  openStatus,
  DAY_MS,
} from '../src/lib/domain';
import {
  expiringWarning,
  isValidAccessCode,
  isValidUsername,
  nextNumericAccessCode,
  normalizeAccessCode,
  normalizeUsername,
} from '../src/lib/access-codes';
import {
  detectColumnMapping,
  parseCsvBuffer,
  parseFlexibleDate,
  parseSpreadsheetFile,
} from '../src/server/excel-import';
import { hashRouteSlug, openUrlToken, sealUrlToken } from '../src/lib/url-hash';
import {
  computeFoodForUnit,
  estimateNutritionFromText,
  searchLocalFoods,
} from '../src/lib/foods-catalog';
import { personalPlusPricing, planPriceCents, saasPlans } from '../src/lib/saas-plans';
describe('reglas del gimnasio', () => {
  const now = new Date('2026-09-18T18:00:00Z');
  const active = {
    status: 'ACTIVE',
    paid: true,
    startsAt: new Date('2026-09-01'),
    endsAt: new Date('2026-10-01'),
    allBranches: false,
    branchIds: ['centro'],
  };
  it('distingue vencimiento, falta de pago y congelación', () => {
    expect(membershipState(active, now)).toBe('Activa');
    expect(membershipState({ ...active, paid: false }, now)).toBe('Pago pendiente');
    expect(membershipState({ ...active, status: 'FROZEN' }, now)).toBe('Congelada');
    expect(membershipState({ ...active, endsAt: now }, now)).toBe('Vencida');
  });
  it('restringe el acceso por sucursal', () => {
    expect(membershipAllows(active, 'norte', now)).toBe(false);
    expect(membershipAllows(active, 'centro', now)).toBe(true);
    expect(membershipAllows({ ...active, allBranches: true }, 'norte', now)).toBe(true);
  });
  it('conserva exactamente el tiempo restante al congelar', () => {
    expect(freezeRemaining(new Date(now.getTime() + 3.5 * DAY_MS), now)).toBe(3.5 * DAY_MS);
    expect(() => freezeRemaining(now, now)).toThrow();
  });
  it('el fondo no se cuenta como ingreso y la devolución afecta a su método real', () => {
    const totals = cashTotals({
      openingCents: 50000,
      sales: [
        { totalCents: 10000, method: 'CASH' },
        { totalCents: 20000, method: 'TRANSFER' },
      ],
      refunds: [{ totalCents: 5000, refundMethod: 'CASH' }],
      movements: [{ amountCents: -10000 }],
    });
    expect(totals).toEqual({ cash: 5000, transfer: 20000, net: 25000, expected: 45000 });
  });
  it('un cierre festivo prevalece sobre el horario habitual en hora local', () => {
    expect(
      openStatus(
        [{ weekday: 5, closed: false, opens: '06:00', closes: '22:00' }],
        [{ date: '2026-09-18', closed: true, opens: null, closes: null, reason: 'Festivo' }],
        'America/Mexico_City',
        now,
      ),
    ).toEqual({ open: false, label: 'Festivo' });
  });
});

describe('códigos cortos, @usuario y avisos de vencimiento', () => {
  it('normaliza y valida @usuarios únicos y códigos cortos', () => {
    expect(normalizeUsername(' @Mariana_Fit ')).toBe('mariana_fit');
    expect(isValidUsername('@carlos.99')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('con espacio')).toBe(false);
    expect(normalizeAccessCode(' #10 42 ')).toBe('1042');
    expect(isValidAccessCode('A-104')).toBe(true);
    expect(nextNumericAccessCode(['1001', '1004', 'A-2'])).toBe('1005');
  });

  it('muestra aviso cuando faltan 5 días o menos para vencer', () => {
    expect(expiringWarning(6)).toBeNull();
    expect(expiringWarning(5)).toBe('Recuerda actualizar tu membresía: vence en 5 días.');
    expect(expiringWarning(3)).toBe('Recuerda actualizar tu membresía: vence en 3 días.');
    expect(expiringWarning(1)).toBe('Recuerda actualizar tu membresía: vence hoy.');
  });
});

describe('importación de Excel / CSV de clientes', () => {
  it('detecta encabezados en español y parsea fechas en distintos formatos', async () => {
    const csv = [
      'No. Socio;Nombre Completo;Teléfono;Plan;Vencimiento;Estado',
      '101;Mariana López;+525511223344;Mensual;15/12/2026;Activa',
      '102;Carlos Pérez;5599887766;Trimestral;2027-01-10;Activa',
      ';Sofía Ruiz;;Mensual;20 dic 2026;Congelada',
    ].join('\n');

    const rows = parseCsvBuffer(csv);
    expect(rows).toHaveLength(4);
    const mapping = detectColumnMapping(rows[0]);
    expect(mapping.accessCode).toBe(0);
    expect(mapping.name).toBe(1);
    expect(mapping.phone).toBe(2);
    expect(mapping.planName).toBe(3);
    expect(mapping.endsAt).toBe(4);
    expect(mapping.status).toBe(5);

    const parsedDate = parseFlexibleDate('15/12/2026', 'America/Mexico_City', true);
    expect(parsedDate).not.toBeNull();

    const preview = await parseSpreadsheetFile(
      Buffer.from(csv, 'utf8'),
      'lista-clientes.csv',
      'America/Mexico_City',
    );
    expect(preview.validRows).toHaveLength(3);
    expect(preview.validRows[0]).toMatchObject({
      accessCode: '101',
      name: 'Mariana López',
      planName: 'Mensual',
      status: 'ACTIVE',
    });
    expect(preview.validRows[2].status).toBe('FROZEN');
    expect(preview.validRows[2].endsAt).not.toBeNull();
  });

  it('lee archivos .xlsx reales multi-hoja, combina Nombre+Apellidos, soporta CSV Windows-1252 y permite multipart en sameOrigin', async () => {
    const crc32 = (buf: Buffer) => {
      let c = 0xffffffff;
      for (const b of buf) {
        c ^= b;
        for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
      return (c ^ 0xffffffff) >>> 0;
    };
    const makeZip = (files: Record<string, string>) => {
      const parts: Buffer[] = [];
      const central: Buffer[] = [];
      let offset = 0;
      for (const [name, content] of Object.entries(files)) {
        const nameBuf = Buffer.from(name, 'utf8');
        const data = Buffer.from(content, 'utf8');
        const comp = deflateRawSync(data);
        const crc = crc32(data);
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(8, 8);
        lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(comp.length, 18);
        lh.writeUInt32LE(data.length, 22);
        lh.writeUInt16LE(nameBuf.length, 26);
        parts.push(lh, nameBuf, comp);
        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0);
        ch.writeUInt16LE(20, 4);
        ch.writeUInt16LE(20, 6);
        ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(crc, 16);
        ch.writeUInt32LE(comp.length, 20);
        ch.writeUInt32LE(data.length, 24);
        ch.writeUInt16LE(nameBuf.length, 28);
        ch.writeUInt32LE(offset, 42);
        central.push(ch, nameBuf);
        offset += lh.length + nameBuf.length + comp.length;
      }
      const cdBuf = Buffer.concat(central);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(Object.keys(files).length, 8);
      eocd.writeUInt16LE(Object.keys(files).length, 10);
      eocd.writeUInt32LE(cdBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);
      return Buffer.concat([...parts, cdBuf, eocd]);
    };

    const xlsx = makeZip({
      '[Content_Types].xml':
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels':
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':
        '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Portada" sheetId="1" r:id="rId1"/><sheet name="Socios" sheetId="2" r:id="rId2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Gym Titan</t></is></c></row></sheetData></worksheet>',
      'xl/worksheets/sheet2.xml':
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>ID</t></is></c><c r="B1" t="inlineStr"><is><t>Nombre</t></is></c><c r="C1" t="inlineStr"><is><t>Apellidos</t></is></c><c r="D1" t="inlineStr"><is><t>Vencimiento</t></is></c></row><row r="2"><c r="A2"><v>2001</v></c><c r="B2" t="inlineStr"><is><t>Ana</t></is></c><c r="C2" t="inlineStr"><is><t>Peña López</t></is></c><c r="D2" t="inlineStr"><is><t>31/12/2026</t></is></c></row></sheetData></worksheet>',
    });

    const xlsxPreview = await parseSpreadsheetFile(xlsx, 'clientes.xlsx', 'America/Mexico_City');
    expect(xlsxPreview.activeSheet).toBe('Socios');
    expect(xlsxPreview.sheets).toEqual(['Portada', 'Socios']);
    expect(xlsxPreview.validRows).toHaveLength(1);
    expect(xlsxPreview.validRows[0]).toMatchObject({
      accessCode: '2001',
      name: 'Ana Peña López',
    });

    const latin1Csv = Buffer.from('Nombre,Vencimiento\r\nJosé Peña,31/12/2026\r\n', 'latin1');
    const csvPreview = await parseSpreadsheetFile(latin1Csv, 'excel-win.csv', 'America/Mexico_City');
    expect(csvPreview.validRows[0].name).toBe('José Peña');

    const unknownHeaders = await parseSpreadsheetFile(
      Buffer.from('ColA,ColB\nJuan Perez,5511223344\n', 'utf8'),
      'sin-encabezados.csv',
      'America/Mexico_City',
    );
    expect(unknownHeaders.needsNameMapping).toBe(true);
    expect(unknownHeaders.sampleRows).toHaveLength(1);

    const multipartReq = new Request('http://localhost:3000/api/members/import', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        'content-type': 'multipart/form-data; boundary=----abc',
      },
    });
    expect(() => sameOrigin(multipartReq, { allowNonJson: true })).not.toThrow();
    expect(() => sameOrigin(multipartReq)).toThrow();

    const badOriginReq = new Request('http://localhost:3000/api/members/import', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        'content-type': 'multipart/form-data; boundary=----abc',
      },
    });
    expect(() => sameOrigin(badOriginReq, { allowNonJson: true })).toThrow();
  });
});

describe('hasheo de URLs y búsqueda nutricional estimada', () => {
  it('sella y abre tokens de URL opacos rechazando manipulación o propósito distinto', () => {
    const token = sealUrlToken('verify-account', JSON.stringify({ email: 'ana@gymia.test' }));
    expect(token).not.toContain('ana@gymia.test');
    expect(openUrlToken('verify-account', token)).toBe(JSON.stringify({ email: 'ana@gymia.test' }));
    expect(openUrlToken('avatar', token)).toBeNull();
    expect(openUrlToken('verify-account', `${token}x`)).toBeNull();
    expect(hashRouteSlug('personal')).toHaveLength(16);
    expect(hashRouteSlug('personal')).toBe(hashRouteSlug('personal'));
    expect(hashRouteSlug('personal')).not.toBe(hashRouteSlug('kiosco'));
  });

  it('encuentra alimentos comunes en español con macros estimados', () => {
    const items = searchLocalFoods('pechuga pollo');
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].calories).toBeGreaterThan(100);
    expect(items[0].proteinGrams).toBeGreaterThan(20);
    expect(items[0].source).toContain('estimado');

    const chicken200g = computeFoodForUnit(items[0], 'grams', 200);
    expect(chicken200g.calories).toBe(items[0].calories * 2);
    expect(chicken200g.proteinGrams).toBe(items[0].proteinGrams * 2);

    const freeEst = estimateNutritionFromText('200g pechuga de pollo, 1 taza arroz y 2 tortillas');
    expect(freeEst.matched).toBe(true);
    expect(freeEst.calories).toBeGreaterThan(500);
    expect(freeEst.proteinGrams).toBeGreaterThan(55);
  });
});

describe('precios SaaS y cobro anual (1 mes gratis)', () => {
  it('mantiene Básico en $499 MXN/mes y calcula anual exactamente a 11 meses', () => {
    expect(saasPlans.BASIC.priceCents).toBe(49_900);
    expect(planPriceCents('BASIC', 'MONTHLY')).toBe(49_900);
    expect(planPriceCents('BASIC', 'ANNUAL')).toBe(49_900 * 11);
    expect(planPriceCents('LITE', 'ANNUAL')).toBe(saasPlans.LITE.priceCents * 11);
    expect(planPriceCents('STANDARD', 'ANNUAL')).toBe(saasPlans.STANDARD.priceCents * 11);
    expect(planPriceCents('PREMIUM', 'ANNUAL')).toBe(saasPlans.PREMIUM.priceCents * 11);
    expect(personalPlusPricing.monthlyCents).toBe(9_900);
    expect(personalPlusPricing.annualCents).toBe(108_900);
  });

  it('valida acceso a clases grupales según membresía o paquete pagado', () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const basicMem = {
      status: 'ACTIVE',
      paid: true,
      startsAt: new Date(now.getTime() - DAY_MS),
      endsAt: new Date(now.getTime() + 20 * DAY_MS),
      planId: 'plan-basico',
      groupClasses: false,
    };
    const vipMem = { ...basicMem, planId: 'plan-vip', groupClasses: true };

    expect(
      memberCanJoinClass({ accessMode: 'INCLUDED_IN_PLAN', allowedPlanIds: [] }, [basicMem], now)
        .allowed,
    ).toBe(false);
    expect(
      memberCanJoinClass({ accessMode: 'INCLUDED_IN_PLAN', allowedPlanIds: [] }, [vipMem], now)
        .allowed,
    ).toBe(true);
    expect(
      memberCanJoinClass(
        { accessMode: 'SPECIFIC_PLANS', allowedPlanIds: ['plan-spinning'] },
        [vipMem],
        now,
      ).allowed,
    ).toBe(false);
    expect(
      memberCanJoinClass(
        { accessMode: 'SPECIFIC_PLANS', allowedPlanIds: ['plan-vip'] },
        [vipMem],
        now,
      ).allowed,
    ).toBe(true);
    expect(
      memberCanJoinClass({ accessMode: 'ANY_ACTIVE', allowedPlanIds: [] }, [basicMem], now).allowed,
    ).toBe(true);
  });
});

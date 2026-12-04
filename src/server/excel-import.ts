import { readSheet } from 'read-excel-file/node';
import { fromZonedTime } from 'date-fns-tz';
import { AppError, DAY_MS } from '@/lib/domain';
import { normalizeAccessCode } from '@/lib/access-codes';

export type ImportColumnKey =
  | 'accessCode'
  | 'name'
  | 'phone'
  | 'email'
  | 'planName'
  | 'startsAt'
  | 'endsAt'
  | 'status';

export type ColumnMapping = Partial<Record<ImportColumnKey, number>>;

export type ParsedImportRow = {
  rowNumber: number;
  accessCode: string;
  name: string;
  phone: string;
  email: string;
  planName: string;
  startsAt: string | null;
  endsAt: string | null;
  status: 'ACTIVE' | 'FROZEN' | 'CANCELLED' | 'UNPAID';
  warning?: string;
};

export type SpreadsheetPreview = {
  headers: string[];
  mapping: ColumnMapping;
  totalRows: number;
  validRows: ParsedImportRow[];
  errors: { rowNumber: number; message: string }[];
};

const HEADER_PATTERNS: Record<ImportColumnKey, RegExp[]> = {
  accessCode: [
    /^id$/i,
    /codigo/i,
    /clave/i,
    /matricula/i,
    /no\.?\s*(de\s*)?(socio|cliente|miembro|usuario|id)?$/i,
    /num(ero)?\s*(de\s*)?(socio|cliente|id)?/i,
    /folio/i,
    /pin/i,
    /access.?code/i,
    /credencial/i,
  ],
  name: [
    /^nombre/i,
    /cliente/i,
    /socio/i,
    /usuario/i,
    /miembro/i,
    /alumno/i,
    /name/i,
    /integrante/i,
  ],
  phone: [/tel(efono)?/i, /cel(ular)?/i, /whatsapp/i, /movil/i, /phone/i],
  email: [/correo/i, /e-?mail/i, /mail/i],
  planName: [/plan/i, /membresia/i, /paquete/i, /tipo/i, /modalidad/i, /tarifa/i],
  startsAt: [/inicio/i, /alta/i, /inscripcion/i, /ingreso/i, /start/i, /desde/i],
  endsAt: [
    /venc(e|imiento)/i,
    /vigencia/i,
    /expira/i,
    /corte/i,
    /fin(al)?/i,
    /proximo\s*pago/i,
    /hasta/i,
    /end/i,
    /expire/i,
  ],
  status: [/estado/i, /estatus/i, /status/i, /activo/i, /pagado/i, /situacion/i],
};

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function parseCsvBuffer(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > commaCount && tabCount > semicolonCount
      ? '\t'
      : semicolonCount > commaCount
        ? ';'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

const SPANISH_MONTHS: Record<string, number> = {
  ene: 0,
  enero: 0,
  feb: 1,
  febrero: 1,
  mar: 2,
  marzo: 2,
  abr: 3,
  abril: 3,
  may: 4,
  mayo: 4,
  jun: 5,
  junio: 5,
  jul: 6,
  julio: 6,
  ago: 7,
  agosto: 7,
  sep: 8,
  sept: 8,
  septiembre: 8,
  oct: 9,
  octubre: 9,
  nov: 10,
  noviembre: 10,
  dic: 11,
  diciembre: 11,
};

export function parseFlexibleDate(
  raw: unknown,
  timezone: string,
  endOfDay = false,
): Date | null {
  if (raw == null || raw === '') return null;
  const suffix = endOfDay ? 'T23:59:59' : 'T00:00:00';
  const buildLocal = (year: number, monthIndex: number, day: number) => {
    if (year < 1950 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31)
      return null;
    const yyyy = String(year).padStart(4, '0');
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const parsed = fromZonedTime(`${yyyy}-${mm}-${dd}${suffix}`, timezone);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return buildLocal(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate());
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw) * DAY_MS;
    const d = new Date(utcMs);
    return buildLocal(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  const text = stripAccents(String(raw)).toLowerCase();
  if (!text) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return buildLocal(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (Latin America standard)
  const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    // If second > 12, it was MM/DD/YYYY
    if (second > 12 && first <= 12) return buildLocal(year, first - 1, second);
    return buildLocal(year, second - 1, first);
  }

  // "15 dic 2026" or "15-dic-2026" or "15 de diciembre de 2026"
  const named = text.match(/^(\d{1,2})[\s/-]+(?:de\s+)?([a-z]{3,12})[\s/-]+(?:de\s+)?(\d{2,4})$/);
  if (named) {
    const monthIndex = SPANISH_MONTHS[named[2]];
    if (monthIndex !== undefined) {
      let year = Number(named[3]);
      if (year < 100) year += 2000;
      return buildLocal(year, monthIndex, Number(named[1]));
    }
  }

  const fallback = new Date(String(raw));
  if (!Number.isNaN(fallback.getTime())) {
    return buildLocal(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  }
  return null;
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalizedHeaders = headers.map((h) => stripAccents(h).toLowerCase());
  const usedIndexes = new Set<number>();

  // Priority order so "No. de socio" maps to accessCode before "Socio" maps to name
  const order: ImportColumnKey[] = [
    'accessCode',
    'email',
    'phone',
    'endsAt',
    'startsAt',
    'planName',
    'status',
    'name',
  ];

  for (const key of order) {
    const patterns = HEADER_PATTERNS[key];
    const index = normalizedHeaders.findIndex(
      (header, i) => !usedIndexes.has(i) && header !== '' && patterns.some((re) => re.test(header)),
    );
    if (index !== -1) {
      mapping[key] = index;
      usedIndexes.add(index);
    }
  }
  return mapping;
}

function parseStatus(raw: unknown): ParsedImportRow['status'] {
  const value = stripAccents(String(raw ?? '')).toLowerCase();
  if (!value) return 'ACTIVE';
  if (/congel|paus|froz/.test(value)) return 'FROZEN';
  if (/cancel|baja|inactiv/.test(value)) return 'CANCELLED';
  if (/pendiente|debe|adeudo|unpaid|no\s*pag/.test(value)) return 'UNPAID';
  return 'ACTIVE';
}

function cellToString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

export async function parseSpreadsheetFile(
  buffer: Buffer,
  fileName: string,
  timezone: string,
  customMapping?: ColumnMapping,
): Promise<SpreadsheetPreview> {
  const lower = fileName.toLowerCase();
  let matrix: unknown[][];

  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    matrix = parseCsvBuffer(buffer.toString('utf8'));
  } else if (lower.endsWith('.xlsx')) {
    try {
      matrix = await readSheet(buffer);
    } catch {
      throw new AppError(
        'No se pudo leer el archivo Excel (.xlsx). Verifica que no tenga contraseña o guárdalo nuevamente como .xlsx o .csv.',
      );
    }
  } else {
    throw new AppError(
      'Formato no compatible. Sube un archivo Excel (.xlsx) o CSV (.csv). Si tienes un .xls antiguo, guárdalo como .xlsx desde Excel.',
    );
  }

  const nonEmptyRows = matrix.filter((r) => r.some((cell) => cell != null && String(cell).trim() !== ''));
  if (nonEmptyRows.length < 2) {
    throw new AppError('El archivo debe incluir una fila de encabezados y al menos un cliente.');
  }

  // Locate the best header row within the first 5 non-empty rows
  let headerRowIndex = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(5, nonEmptyRows.length - 1); i += 1) {
    const candidateHeaders = nonEmptyRows[i].map(cellToString);
    const detected = detectColumnMapping(candidateHeaders);
    const score = Object.keys(detected).length;
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  const headers = nonEmptyRows[headerRowIndex].map((cell, idx) => cellToString(cell) || `Columna ${idx + 1}`);
  const mapping: ColumnMapping = {
    ...detectColumnMapping(headers),
    ...(customMapping || {}),
  };

  if (mapping.name === undefined) {
    throw new AppError(
      'No encontramos la columna de Nombre en tu archivo. Asegúrate de incluir un encabezado como "Nombre" o "Cliente".',
    );
  }

  const dataRows = nonEmptyRows.slice(headerRowIndex + 1);
  const validRows: ParsedImportRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = headerRowIndex + i + 2;
    const rawName = cellToString(row[mapping.name]);
    if (!rawName) continue;

    if (rawName.length < 2) {
      errors.push({ rowNumber, message: `Nombre demasiado corto ("${rawName}").` });
      continue;
    }

    const rawCode =
      mapping.accessCode !== undefined ? normalizeAccessCode(cellToString(row[mapping.accessCode])) : '';
    const rawPhone = mapping.phone !== undefined ? cellToString(row[mapping.phone]).slice(0, 25) : '';
    const rawEmail =
      mapping.email !== undefined ? cellToString(row[mapping.email]).toLowerCase() : '';
    const email = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : '';
    const planName =
      mapping.planName !== undefined ? cellToString(row[mapping.planName]).slice(0, 80) : '';

    const rawStarts = mapping.startsAt !== undefined ? row[mapping.startsAt] : null;
    const rawEnds = mapping.endsAt !== undefined ? row[mapping.endsAt] : null;
    const startsDate = parseFlexibleDate(rawStarts, timezone, false);
    const endsDate = parseFlexibleDate(rawEnds, timezone, true);
    const status = mapping.status !== undefined ? parseStatus(row[mapping.status]) : 'ACTIVE';

    let warning: string | undefined;
    if (rawEmail && !email) warning = 'Correo con formato inválido (se omitió el correo).';
    if (rawEnds && !endsDate) {
      warning = `${warning ? `${warning} ` : ''}No se reconoció la fecha de vencimiento ("${cellToString(rawEnds)}").`;
    }

    validRows.push({
      rowNumber,
      accessCode: rawCode,
      name: rawName.slice(0, 100),
      phone: rawPhone,
      email,
      planName,
      startsAt: startsDate ? startsDate.toISOString() : null,
      endsAt: endsDate ? endsDate.toISOString() : null,
      status,
      warning,
    });
  }

  return {
    headers,
    mapping,
    totalRows: dataRows.length,
    validRows,
    errors,
  };
}

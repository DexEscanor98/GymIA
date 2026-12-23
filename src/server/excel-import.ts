import readXlsxFile from 'read-excel-file/node';
import { fromZonedTime } from 'date-fns-tz';
import { AppError, DAY_MS } from '@/lib/domain';
import { normalizeAccessCode } from '@/lib/access-codes';

export type ImportColumnKey =
  | 'accessCode'
  | 'name'
  | 'lastName'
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
  sheets: string[];
  activeSheet: string;
  needsNameMapping: boolean;
  sampleRows: string[][];
  totalRows: number;
  validRows: ParsedImportRow[];
  errors: { rowNumber: number; message: string }[];
};

const HEADER_PATTERNS: Record<ImportColumnKey, RegExp[]> = {
  accessCode: [
    /^#$/,
    /^id(\s*(de\s*)?(socio|cliente|miembro|usuario))?$/i,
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
  lastName: [/apellido/i, /last.?name/i, /surname/i, /paterno/i],
  name: [
    /^nombre/i,
    /nombre\s*completo/i,
    /cliente/i,
    /socio/i,
    /usuario/i,
    /miembro/i,
    /alumno/i,
    /atleta/i,
    /persona/i,
    /participante/i,
    /afiliado/i,
    /titular/i,
    /inscrito/i,
    /name/i,
    /integrante/i,
  ],
  phone: [/tel(efono)?/i, /cel(ular)?/i, /whats(app)?/i, /movil/i, /phone/i, /contacto/i],
  email: [/correo/i, /e-?mail/i, /mail/i],
  planName: [
    /plan/i,
    /membresia/i,
    /paquete/i,
    /mensualidad/i,
    /cuota/i,
    /tipo/i,
    /modalidad/i,
    /tarifa/i,
    /suscripcion/i,
  ],
  startsAt: [
    /inicio/i,
    /alta/i,
    /inscripcion/i,
    /ingreso/i,
    /registro/i,
    /fecha\s*(de\s*)?(inicio|alta|ingreso|pago|inscripcion)/i,
    /start/i,
    /desde/i,
  ],
  endsAt: [
    /venc(e|imiento)/i,
    /vigencia/i,
    /expira/i,
    /corte/i,
    /fin(al)?/i,
    /proximo\s*pago/i,
    /renovacion/i,
    /hasta/i,
    /end/i,
    /expire/i,
  ],
  status: [/estado/i, /estatus/i, /status/i, /activo/i, /pagado/i, /situacion/i, /condicion/i],
};

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function decodeTextBuffer(buffer: Buffer): string {
  // Handle UTF-16LE / UTF-16BE BOM exported by some Excel versions
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buffer.subarray(2));
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer.subarray(2));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Spanish Excel on Windows exports CSV files in Windows-1252 (Latin-1)
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseHtmlTable(html: string): string[][] {
  const rows: string[][] = [];
  const trMatches = html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trMatches) {
    const cells: string[] = [];
    const cellMatches = tr[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi);
    for (const cell of cellMatches) {
      cells.push(decodeHtmlEntities(cell[1]));
    }
    if (cells.some((c) => c !== '')) rows.push(cells);
  }
  return rows;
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
  jan: 0,
  january: 0,
  feb: 1,
  febrero: 1,
  february: 1,
  mar: 2,
  marzo: 2,
  march: 2,
  abr: 3,
  abril: 3,
  apr: 3,
  april: 3,
  may: 4,
  mayo: 4,
  jun: 5,
  junio: 5,
  june: 5,
  jul: 6,
  julio: 6,
  july: 6,
  ago: 7,
  agosto: 7,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  septiembre: 8,
  september: 8,
  oct: 9,
  octubre: 9,
  october: 9,
  nov: 10,
  noviembre: 10,
  november: 10,
  dic: 11,
  diciembre: 11,
  dec: 11,
  december: 11,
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
  const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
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

  // Priority order so "No. de socio" maps to accessCode before "Socio" maps to name,
  // and "Apellidos" maps to lastName before "Nombre"
  const order: ImportColumnKey[] = [
    'accessCode',
    'email',
    'phone',
    'endsAt',
    'startsAt',
    'planName',
    'status',
    'lastName',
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
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  return String(value).trim();
}

function scoreMatrix(matrix: unknown[][]): { headerRowIndex: number; score: number } {
  const nonEmpty = matrix.filter((r) => r.some((cell) => cell != null && String(cell).trim() !== ''));
  if (nonEmpty.length < 2) return { headerRowIndex: 0, score: -1 };
  let headerRowIndex = 0;
  let bestScore = -1;
  const maxCheck = Math.min(10, nonEmpty.length - 1);
  for (let i = 0; i < maxCheck; i += 1) {
    const candidateHeaders = nonEmpty[i].map(cellToString);
    const detected = detectColumnMapping(candidateHeaders);
    const score = Object.keys(detected).length + (detected.name !== undefined ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }
  return { headerRowIndex, score: bestScore };
}

export async function parseSpreadsheetFile(
  buffer: Buffer,
  fileName: string,
  timezone: string,
  customMapping?: ColumnMapping,
  requestedSheetName?: string,
): Promise<SpreadsheetPreview> {
  const lower = fileName.toLowerCase();
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  const isOle2LegacyXls =
    buffer.length >= 4 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;

  let matrix: unknown[][] = [];
  let sheetNames: string[] = [];
  let activeSheet = 'Hoja 1';

  if (isOle2LegacyXls) {
    throw new AppError(
      'Este archivo es un Excel antiguo (.xls de 1997-2003). Ábrelo en Excel o Google Sheets, elige "Guardar como" → "Libro de Excel (.xlsx)" o "CSV (.csv)" y vuelve a subirlo.',
    );
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || isZipMagic) {
    try {
      const sheets = await readXlsxFile(buffer);
      if (!sheets.length) {
        throw new AppError('El archivo Excel no contiene hojas con datos.');
      }
      sheetNames = sheets.map((s) => s.sheet);

      let chosen = requestedSheetName
        ? sheets.find((s) => s.sheet === requestedSheetName)
        : undefined;

      if (!chosen) {
        // Auto-select the sheet with the best header match & non-empty client rows
        let bestSheet = sheets[0];
        let bestSheetScore = -2;
        for (const s of sheets) {
          const { score } = scoreMatrix(s.data);
          if (score > bestSheetScore) {
            bestSheetScore = score;
            bestSheet = s;
          }
        }
        chosen = bestSheet;
      }

      activeSheet = chosen.sheet;
      matrix = chosen.data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'No se pudo leer el archivo Excel (.xlsx). Verifica que no tenga contraseña ni esté dañado, o guárdalo nuevamente como .xlsx o .csv.',
      );
    }
  } else if (
    lower.endsWith('.csv') ||
    lower.endsWith('.tsv') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.xls')
  ) {
    const decoded = decodeTextBuffer(buffer);
    if (/<table\b/i.test(decoded) && /<tr\b/i.test(decoded)) {
      matrix = parseHtmlTable(decoded);
      activeSheet = 'Tabla';
      sheetNames = ['Tabla'];
    } else if (lower.endsWith('.xls')) {
      throw new AppError(
        'Formato .xls antiguo no compatible. Ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)" o "CSV (.csv)".',
      );
    } else {
      matrix = parseCsvBuffer(decoded);
      activeSheet = 'CSV';
      sheetNames = ['CSV'];
    }
  } else {
    throw new AppError(
      'Formato no compatible. Sube un archivo Excel (.xlsx) o CSV (.csv).',
    );
  }

  const nonEmptyRows = matrix.filter((r) =>
    r.some((cell) => cell != null && String(cell).trim() !== ''),
  );
  if (nonEmptyRows.length < 2) {
    throw new AppError(
      'La hoja seleccionada debe tener una fila de encabezados y al menos un cliente.',
    );
  }

  const { headerRowIndex } = scoreMatrix(nonEmptyRows);
  const maxCols = nonEmptyRows
    .slice(headerRowIndex, headerRowIndex + 25)
    .reduce((max, r) => Math.max(max, r.length), 0);

  const rawHeaderRow = nonEmptyRows[headerRowIndex] || [];
  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const label = cellToString(rawHeaderRow[idx]);
    return label || `Columna ${idx + 1}`;
  });

  const mapping: ColumnMapping = customMapping
    ? { ...customMapping }
    : detectColumnMapping(headers);

  const dataRows = nonEmptyRows.slice(headerRowIndex + 1);
  const sampleRows = dataRows
    .slice(0, 5)
    .map((r) => Array.from({ length: maxCols }, (_, idx) => cellToString(r[idx])));

  if (mapping.name === undefined) {
    return {
      headers,
      mapping,
      sheets: sheetNames,
      activeSheet,
      needsNameMapping: true,
      sampleRows,
      totalRows: dataRows.length,
      validRows: [],
      errors: [],
    };
  }

  const validRows: ParsedImportRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = headerRowIndex + i + 2;
    const firstPart = cellToString(row[mapping.name]);
    const lastPart =
      mapping.lastName !== undefined && mapping.lastName !== mapping.name
        ? cellToString(row[mapping.lastName])
        : '';
    const rawName = [firstPart, lastPart].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!rawName) continue;

    if (rawName.length < 2) {
      errors.push({ rowNumber, message: `Nombre demasiado corto ("${rawName}").` });
      continue;
    }

    const rawCode =
      mapping.accessCode !== undefined
        ? normalizeAccessCode(cellToString(row[mapping.accessCode]))
        : '';
    const rawPhone =
      mapping.phone !== undefined ? cellToString(row[mapping.phone]).slice(0, 25) : '';
    const rawEmail =
      mapping.email !== undefined ? cellToString(row[mapping.email]).toLowerCase() : '';
    const email = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : '';
    const rawPlanName =
      mapping.planName !== undefined ? cellToString(row[mapping.planName]).slice(0, 80) : '';
    const planName = /^(sin\s*membres[ií]a|ningun[ao]|n\/a|-+|—)$/i.test(rawPlanName)
      ? ''
      : rawPlanName;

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
    sheets: sheetNames,
    activeSheet,
    needsNameMapping: false,
    sampleRows,
    totalRows: dataRows.length,
    validRows,
    errors,
  };
}

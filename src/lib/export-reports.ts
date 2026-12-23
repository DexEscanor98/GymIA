export const MEMBER_EXCEL_HEADERS = [
  'ID',
  'Nombre',
  'Teléfono',
  'Correo',
  'Plan',
  'Inicio',
  'Vencimiento',
  'Estado',
] as const;

export const MEMBER_EXCEL_TEMPLATE_ROWS: string[][] = [
  ['1001', 'Cliente Ejemplo 1', '+525511223344', 'cliente1@ejemplo.com', 'Mensual', '2026-12-01', '2026-12-31', 'Activa'],
  ['1002', 'Cliente Ejemplo 2', '+525599887766', '', 'Trimestral', '2026-12-01', '2027-03-01', 'Activa'],
];

export function downloadCsvExcel(filename: string, headers: readonly string[], rows: (string | number | null | undefined)[][]) {
  const escapeCell = (value: string | number | null | undefined) => {
    const str = String(value ?? '');
    if (/[",\n\r;]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  // UTF-8 BOM so Microsoft Excel renders Spanish accents and ñ properly
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printThermalTicket(params: {
  gymName: string;
  branchName?: string;
  folio: string;
  dateLabel: string;
  customerName?: string;
  methodLabel: string;
  reference?: string | null;
  items: { label: string; quantity: number; unitCents: number; totalCents: number }[];
  totalCents: number;
  debtCents?: number;
}) {
  const popup = window.open('', '_blank', 'width=360,height=640');
  if (!popup) return false;
  const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const rowsHtml = params.items
    .map(
      (item) => `
        <tr>
          <td style="padding:4px 0;">${escapeHtml(item.label)}<br/><small>${item.quantity} × ${fmt(item.unitCents)}</small></td>
          <td style="text-align:right;vertical-align:top;padding:4px 0;font-weight:600;">${fmt(item.totalCents)}</td>
        </tr>`,
    )
    .join('');

  popup.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Ticket ${escapeHtml(params.folio)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; width: 72mm; margin: 0 auto; color: #111; font-size: 12px; line-height: 1.4; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 4px; }
    .center { text-align: center; }
    .line { border-top: 1px dashed #444; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; }
    .total { font-size: 15px; font-weight: 700; display: flex; justify-content: space-between; }
    .no-print { margin-top: 14px; text-align: center; }
    .no-print button { padding: 8px 14px; border-radius: 8px; border: 1px solid #222; background: #111; color: #fff; cursor: pointer; font-weight: 600; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(params.gymName)}</h1>
  ${params.branchName ? `<div class="center">${escapeHtml(params.branchName)}</div>` : ''}
  <div class="center">${escapeHtml(params.dateLabel)}</div>
  <div class="center">Folio: ${escapeHtml(params.folio)}</div>
  <div class="line"></div>
  ${params.customerName ? `<div><strong>Cliente:</strong> ${escapeHtml(params.customerName)}</div>` : ''}
  <div><strong>Pago:</strong> ${escapeHtml(params.methodLabel)}${params.reference ? ` (${escapeHtml(params.reference)})` : ''}</div>
  <div class="line"></div>
  <table>${rowsHtml}</table>
  <div class="line"></div>
  <div class="total"><span>TOTAL PAGADO</span><span>${fmt(params.totalCents)} MXN</span></div>
  ${params.debtCents && params.debtCents > 0 ? `<div style="margin-top:4px;display:flex;justify-content:space-between;"><span>Saldo pendiente:</span><strong>${fmt(params.debtCents)} MXN</strong></div>` : ''}
  <div class="line"></div>
  <div class="center">¡Gracias por entrenar con nosotros!</div>
  <div class="center" style="opacity:.7;font-size:10px;margin-top:4px;">Emitido con GymIA</div>
  <div class="no-print"><button onclick="window.print()">Imprimir ticket</button></div>
</body>
</html>`);
  popup.document.close();
  setTimeout(() => {
    try {
      popup.focus();
      popup.print();
    } catch {
      // ignore if user closed popup
    }
  }, 250);
  return true;
}

export function printCashCutReport(params: {
  gymName: string;
  dayLabel: string;
  cashCents: number;
  transferCents: number;
  netCents: number;
  shifts: {
    staffName: string;
    openedAt: string;
    closedAt: string | null;
    openingCents: number;
    expectedCents: number;
    transferCents: number;
    countedCents: number | null;
  }[];
  sales: {
    label: string;
    dateLabel: string;
    memberName: string;
    methodLabel: string;
    totalCents: number;
    cancelled: boolean;
  }[];
}) {
  const popup = window.open('', '_blank', 'width=840,height=900');
  if (!popup) return false;
  const fmt = (cents: number) => `$${(cents / 100).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

  popup.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Corte de caja - ${escapeHtml(params.gymName)} (${escapeHtml(params.dayLabel)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 780px; margin: 24px auto; color: #0f172a; padding: 0 18px; }
    h1 { margin: 0; font-size: 22px; }
    .sub { color: #475569; margin: 4px 0 18px; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; }
    .card small { display: block; color: #64748b; font-size: 12px; }
    .card strong { font-size: 18px; }
    h2 { font-size: 16px; margin: 20px 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 6px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .right { text-align: right; }
    .cancelled { color: #b91c1c; text-decoration: line-through; }
    .no-print { margin-top: 18px; }
    .no-print button { padding: 10px 16px; border-radius: 10px; border: 0; background: #0071e3; color: #fff; font-weight: 600; cursor: pointer; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <h1>Corte de caja · ${escapeHtml(params.gymName)}</h1>
  <div class="sub">Fecha de reporte: ${escapeHtml(params.dayLabel)} · Generado con GymIA</div>
  <div class="cards">
    <div class="card"><small>Efectivo neto</small><strong>${fmt(params.cashCents)} MXN</strong></div>
    <div class="card"><small>Transferencias</small><strong>${fmt(params.transferCents)} MXN</strong></div>
    <div class="card"><small>Total neto del día</small><strong>${fmt(params.netCents)} MXN</strong></div>
  </div>
  <h2>Turnos de caja (${params.shifts.length})</h2>
  <table>
    <thead><tr><th>Responsable</th><th>Apertura</th><th>Estado</th><th class="right">Fondo</th><th class="right">Esperado efvo.</th><th class="right">Contado</th></tr></thead>
    <tbody>
      ${params.shifts
        .map(
          (s) => `<tr>
            <td>${escapeHtml(s.staffName)}</td>
            <td>${escapeHtml(s.openedAt)}</td>
            <td>${s.closedAt ? `Cerrado (${escapeHtml(s.closedAt)})` : 'Abierto'}</td>
            <td class="right">${fmt(s.openingCents)}</td>
            <td class="right">${fmt(s.expectedCents)}</td>
            <td class="right">${s.countedCents !== null ? fmt(s.countedCents) : '—'}</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>
  <h2>Movimientos recientes (${params.sales.length})</h2>
  <table>
    <thead><tr><th>Concepto</th><th>Cliente</th><th>Fecha</th><th>Método</th><th class="right">Importe</th></tr></thead>
    <tbody>
      ${params.sales
        .map(
          (s) => `<tr class="${s.cancelled ? 'cancelled' : ''}">
            <td>${escapeHtml(s.label)}</td>
            <td>${escapeHtml(s.memberName)}</td>
            <td>${escapeHtml(s.dateLabel)}</td>
            <td>${escapeHtml(s.methodLabel)}</td>
            <td class="right">${fmt(s.totalCents)}</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table>
  <div class="no-print"><button onclick="window.print()">Imprimir / Guardar PDF</button></div>
</body>
</html>`);
  popup.document.close();
  setTimeout(() => {
    try {
      popup.focus();
      popup.print();
    } catch {
      // ignore
    }
  }, 250);
  return true;
}

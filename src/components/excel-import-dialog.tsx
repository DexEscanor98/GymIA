'use client';
import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ColumnMapping,
  ImportColumnKey,
  ParsedImportRow,
  SpreadsheetPreview,
} from '@/server/excel-import';

type PreviewResponse = SpreadsheetPreview;

type CommitResponse = {
  created: number;
  updated: number;
  skipped: number;
  membershipsSet: number;
  errors: { rowNumber: number; name: string; message: string }[];
  imported: {
    id: string;
    name: string;
    accessCode: string;
    endsAt: string | null;
    action: 'created' | 'updated';
  }[];
  message: string;
};

const FIELD_LABELS: [ImportColumnKey, string][] = [
  ['accessCode', 'ID / Código corto'],
  ['name', 'Nombre *'],
  ['lastName', 'Apellidos (opcional)'],
  ['phone', 'Teléfono'],
  ['email', 'Correo electrónico'],
  ['planName', 'Plan / Membresía'],
  ['startsAt', 'Fecha de inicio'],
  ['endsAt', 'Fecha de vencimiento'],
  ['status', 'Estado'],
];

function downloadCsv(filename: string, rows: string[][]) {
  const escapeCell = (v: string) =>
    /[",;\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
  const csv = `\uFEFF${rows.map((r) => r.map(escapeCell).join(',')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function safeJson(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      res.ok
        ? 'Respuesta inesperada del servidor.'
        : `Error del servidor (HTTP ${res.status}). Intenta de nuevo.`,
    );
  }
}

export function ExcelImportDialog({
  open,
  tenantId,
  onClose,
  onImported,
}: {
  open: boolean;
  tenantId: string;
  onClose: () => void;
  onImported: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [activeSheet, setActiveSheet] = useState('');
  const [updateExisting, setUpdateExisting] = useState(true);
  const [result, setResult] = useState<CommitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const resetAndClose = () => {
    setFile(null);
    setPreview(null);
    setMapping({});
    setActiveSheet('');
    setResult(null);
    setError('');
    setDragging(false);
    onClose();
  };

  const runPreview = async (
    selectedFile: File,
    customMapping?: ColumnMapping,
    sheetName?: string,
  ) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      if (customMapping) form.append('mapping', JSON.stringify(customMapping));
      if (sheetName) form.append('sheetName', sheetName);
      const res = await fetch('/api/members/import', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: form,
      });
      const data = (await safeJson(res)) as PreviewResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'No se pudo leer el archivo.');
      setPreview(data);
      setMapping(data.mapping || {});
      setActiveSheet(data.activeSheet || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al analizar el archivo.');
    } finally {
      setBusy(false);
    }
  };

  const handleFilePicked = (picked: File | undefined | null) => {
    if (!picked) return;
    setFile(picked);
    setPreview(null);
    setMapping({});
    setActiveSheet('');
    void runPreview(picked);
  };

  const commitImport = async () => {
    if (!preview || !preview.validRows.length) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/members/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({
          rows: preview.validRows,
          updateExisting,
        }),
      });
      const data = (await safeJson(res)) as CommitResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'No se pudo completar la importación.');
      setResult(data);
      await onImported();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al importar clientes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="athlete-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) resetAndClose();
      }}
    >
      <section className="athlete-modal excel-modal" role="dialog" aria-modal="true">
        <button
          type="button"
          className="icon-button athlete-modal-close"
          aria-label="Cerrar"
          onClick={resetAndClose}
        >
          <X size={20} />
        </button>

        <span className="eyebrow">IMPORTACIÓN MASIVA DESDE EXCEL</span>
        <h2>Importar lista de clientes</h2>
        <p className="personal-muted">
          Sube tu archivo Excel (<code>.xlsx</code>) o CSV (<code>.csv</code>). Detectamos
          automáticamente nombres, apellidos, códigos cortos, teléfonos y fechas de vencimiento. Si
          un cliente no tiene código, Gymia le asigna un número corto único para el kiosco.
        </p>

        {/* Drag & Drop / File Picker */}
        <div
          className={`excel-dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            handleFilePicked(dropped);
          }}
        >
          <div className="excel-toolbar">
            <label className="button primary">
              {busy && !preview ? <Loader2 size={16} className="sa-spin" /> : <Upload size={16} />}
              {file ? 'Cambiar archivo' : 'Seleccionar Excel o CSV'}
              <input
                type="file"
                accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt"
                hidden
                disabled={busy}
                onChange={(e) => {
                  const picked = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  handleFilePicked(picked);
                }}
              />
            </label>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                downloadCsv('plantilla-clientes-gymia.csv', [
                  ['ID', 'Nombre', 'Teléfono', 'Correo', 'Plan', 'Inicio', 'Vencimiento', 'Estado'],
                  [
                    '1001',
                    'Mariana López',
                    '+525511223344',
                    'mariana@ejemplo.com',
                    'Mensual',
                    '01/12/2026',
                    '31/12/2026',
                    'Activa',
                  ],
                  [
                    '1002',
                    'Carlos Pérez',
                    '+525599887766',
                    '',
                    'Mensual',
                    '05/11/2026',
                    '08/12/2026',
                    'Activa',
                  ],
                  ['', 'Sofía Ruiz', '', '', 'Trimestral', '01/12/2026', '01/03/2027', 'Activa'],
                ])
              }
            >
              <Download size={16} /> Descargar plantilla
            </button>
            {file && (
              <span className="excel-file-chip">
                <FileSpreadsheet size={15} /> {file.name}
              </span>
            )}
          </div>
          {!file && (
            <small className="personal-muted">
              También puedes arrastrar y soltar tu archivo <code>.xlsx</code> o <code>.csv</code>{' '}
              aquí (máx. 5 MB).
            </small>
          )}
          {busy && !preview && (
            <small className="personal-muted">Analizando columnas y registros del archivo…</small>
          )}
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {preview && !result && (
          <div className="excel-preview">
            {preview.sheets.length > 1 && (
              <div className="excel-sheet-bar">
                <label className="personal-field" style={{ maxWidth: 320 }}>
                  Hoja de Excel a importar
                  <select
                    value={activeSheet}
                    disabled={busy}
                    onChange={(e) => {
                      const nextSheet = e.target.value;
                      setActiveSheet(nextSheet);
                      if (file) void runPreview(file, undefined, nextSheet);
                    }}
                  >
                    {preview.sheets.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {preview.needsNameMapping && (
              <div className="athlete-warn-pill">
                <AlertTriangle size={16} />
                <span>
                  No reconocimos automáticamente la columna de <strong>Nombre</strong>. Selecciónala
                  abajo en el campo <strong>Nombre *</strong> para cargar tus clientes.
                </span>
              </div>
            )}

            <div className="excel-mapping-grid">
              {FIELD_LABELS.map(([key, label]) => (
                <label key={key} className="personal-field">
                  {label}
                  <select
                    value={mapping[key] ?? ''}
                    disabled={busy}
                    onChange={(e) => {
                      const next: ColumnMapping = { ...mapping };
                      if (e.target.value === '') delete next[key];
                      else next[key] = Number(e.target.value);
                      setMapping(next);
                      if (file) void runPreview(file, next, activeSheet || undefined);
                    }}
                  >
                    <option value="">No importar</option>
                    {preview.headers.map((h, idx) => (
                      <option key={`${h}-${idx}`} value={idx}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {preview.needsNameMapping ? (
              <div className="table-wrap excel-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {preview.headers.map((h, idx) => (
                        <th key={`${h}-${idx}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.sampleRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}>{cell || '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <div className="excel-stats">
                  <span className="badge green">{preview.validRows.length} clientes listos</span>
                  {preview.errors.length > 0 && (
                    <span className="badge amber">{preview.errors.length} fila(s) con error</span>
                  )}
                  <label className="athlete-checkbox">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(e) => setUpdateExisting(e.target.checked)}
                    />
                    <span>Actualizar clientes que ya existan (por código, correo o nombre)</span>
                  </label>
                </div>

                {preview.errors.length > 0 && (
                  <div className="excel-error-list">
                    <strong>Filas omitidas en vista previa:</strong>
                    {preview.errors.slice(0, 6).map((err, idx) => (
                      <small key={idx}>
                        Fila {err.rowNumber}: {err.message}
                      </small>
                    ))}
                  </div>
                )}

                <div className="table-wrap excel-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Fila</th>
                        <th>Código</th>
                        <th>Nombre</th>
                        <th>Plan</th>
                        <th>Vencimiento</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.validRows.slice(0, 15).map((r: ParsedImportRow) => (
                        <tr key={`${r.rowNumber}-${r.name}`}>
                          <td>{r.rowNumber}</td>
                          <td>
                            <code>{r.accessCode || 'Auto'}</code>
                          </td>
                          <td>
                            <strong>{r.name}</strong>
                            {r.warning && <small className="excel-row-warn">{r.warning}</small>}
                          </td>
                          <td>{r.planName || 'Membresía mensual'}</td>
                          <td>
                            {r.endsAt
                              ? new Date(r.endsAt).toLocaleDateString('es-MX')
                              : 'Sin fecha'}
                          </td>
                          <td>
                            {
                              {
                                ACTIVE: 'Activa',
                                FROZEN: 'Congelada',
                                CANCELLED: 'Cancelada',
                                UNPAID: 'Pago pendiente',
                              }[r.status]
                            }
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.validRows.length > 15 && (
                  <small className="personal-muted">
                    Mostrando los primeros 15 de {preview.validRows.length} clientes detectados.
                  </small>
                )}
              </>
            )}

            <div className="inline-actions excel-footer-actions">
              <button
                type="button"
                className="button primary"
                disabled={busy || preview.validRows.length === 0}
                onClick={() => void commitImport()}
              >
                {busy
                  ? 'Importando…'
                  : `Importar ${preview.validRows.length} cliente(s) a la base de datos`}
              </button>
              <button type="button" className="button secondary" onClick={resetAndClose}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {result && (
          <div className="excel-result">
            <div className="excel-result-banner">
              <CheckCircle2 size={24} />
              <div>
                <strong>{result.message}</strong>
                <small>
                  Creados: {result.created} · Actualizados: {result.updated} · Membresías:{' '}
                  {result.membershipsSet}
                  {result.skipped > 0 ? ` · Omitidos: ${result.skipped}` : ''}
                </small>
              </div>
            </div>

            {result.errors.length > 0 && (
              <div className="excel-error-list">
                <strong>Avisos por fila:</strong>
                {result.errors.slice(0, 10).map((err, idx) => (
                  <small key={idx}>
                    Fila {err.rowNumber} ({err.name}): {err.message}
                  </small>
                ))}
              </div>
            )}

            <div className="inline-actions excel-footer-actions">
              {result.imported.length > 0 && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() =>
                    downloadCsv('codigos-acceso-gymia.csv', [
                      ['Código corto', 'Nombre', 'Vencimiento', 'Acción'],
                      ...result.imported.map((item) => [
                        item.accessCode,
                        item.name,
                        item.endsAt ? new Date(item.endsAt).toLocaleDateString('es-MX') : '',
                        item.action === 'created' ? 'Nuevo' : 'Actualizado',
                      ]),
                    ])
                  }
                >
                  <Download size={16} /> Descargar lista con códigos cortos
                </button>
              )}
              <button type="button" className="button primary" onClick={resetAndClose}>
                Listo
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

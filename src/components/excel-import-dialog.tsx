'use client';
import { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import type { ColumnMapping, ImportColumnKey, ParsedImportRow } from '@/server/excel-import';

type PreviewResponse = {
  headers: string[];
  mapping: ColumnMapping;
  totalRows: number;
  validRows: ParsedImportRow[];
  errors: { rowNumber: number; message: string }[];
};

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
  ['name', 'Nombre completo *'],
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
  const [updateExisting, setUpdateExisting] = useState(true);
  const [result, setResult] = useState<CommitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const resetAndClose = () => {
    setFile(null);
    setPreview(null);
    setMapping({});
    setResult(null);
    setError('');
    onClose();
  };

  const runPreview = async (selectedFile: File, customMapping?: ColumnMapping) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      if (customMapping) form.append('mapping', JSON.stringify(customMapping));
      const res = await fetch('/api/members/import', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo leer el archivo.');
      setPreview(data);
      setMapping(data.mapping || {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al analizar el archivo.');
    } finally {
      setBusy(false);
    }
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
      const data = await res.json();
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
          automáticamente nombres, códigos cortos, teléfonos y fechas de vencimiento. Si un cliente
          no tiene código, Gymia le asigna un número corto único para el teclado de entrada.
        </p>

        <div className="excel-toolbar">
          <label className="button primary">
            <Upload size={16} />
            {file ? 'Cambiar archivo' : 'Seleccionar Excel o CSV'}
            <input
              type="file"
              accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              hidden
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (!picked) return;
                setFile(picked);
                void runPreview(picked);
              }}
            />
          </label>
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              downloadCsv('plantilla-clientes-gymia.csv', [
                ['ID', 'Nombre', 'Teléfono', 'Correo', 'Plan', 'Inicio', 'Vencimiento', 'Estado'],
                ['1001', 'Mariana López', '+525511223344', 'mariana@ejemplo.com', 'Mensual', '01/12/2026', '31/12/2026', 'Activa'],
                ['1002', 'Carlos Pérez', '+525599887766', '', 'Mensual', '05/11/2026', '08/12/2026', 'Activa'],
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

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {preview && !result && (
          <div className="excel-preview">
            <div className="excel-mapping-grid">
              {FIELD_LABELS.map(([key, label]) => (
                <label key={key} className="personal-field">
                  {label}
                  <select
                    value={mapping[key] ?? ''}
                    onChange={(e) => {
                      const next: ColumnMapping = { ...mapping };
                      if (e.target.value === '') delete next[key];
                      else next[key] = Number(e.target.value);
                      setMapping(next);
                      if (file) void runPreview(file, next);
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
                  {preview.validRows.slice(0, 15).map((r) => (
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

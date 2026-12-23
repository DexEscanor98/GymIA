'use client';
import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Loader2,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type {
  ColumnMapping,
  ImportColumnKey,
  ParsedImportRow,
  SpreadsheetPreview,
} from '@/server/excel-import';
import {
  downloadCsvExcel,
  MEMBER_EXCEL_HEADERS,
  MEMBER_EXCEL_TEMPLATE_ROWS,
} from '@/lib/export-reports';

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

const SHORT_FIELD_NAMES: Record<ImportColumnKey, string> = {
  accessCode: 'ID',
  name: 'Nombre',
  lastName: 'Apellidos',
  phone: 'Teléfono',
  email: 'Correo',
  planName: 'Plan',
  startsAt: 'Inicio',
  endsAt: 'Vencimiento',
  status: 'Estado',
};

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
  const [showAdvancedMapping, setShowAdvancedMapping] = useState(false);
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
    setShowAdvancedMapping(false);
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
    setShowAdvancedMapping(false);
    void runPreview(picked);
  };

  const updateColumn = (key: ImportColumnKey, rawValue: string) => {
    const next: ColumnMapping = { ...mapping };
    if (rawValue === '') delete next[key];
    else next[key] = Number(rawValue);
    setMapping(next);
    if (file) void runPreview(file, next, activeSheet || undefined);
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

  const detectedSummary = (Object.keys(SHORT_FIELD_NAMES) as ImportColumnKey[])
    .filter((k) => mapping[k] !== undefined)
    .map((k) => SHORT_FIELD_NAMES[k]);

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

        <span className="eyebrow">IMPORTAR DESDE EXCEL</span>
        <h2>Sube tu lista de clientes</h2>
        <p className="personal-muted">
          Usa la misma plantilla que al exportar tus clientes (
          <strong>{MEMBER_EXCEL_HEADERS.join(' · ')}</strong>) o sube tu propio Excel (
          <code>.xlsx</code> / <code>.csv</code>). Todo se detecta automáticamente.
        </p>

        {/* Step 1: Dropzone / File Picker */}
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
              {file ? 'Elegir otro archivo' : 'Subir archivo Excel o CSV'}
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
                downloadCsvExcel(
                  'plantilla-clientes-gymia.csv',
                  MEMBER_EXCEL_HEADERS,
                  MEMBER_EXCEL_TEMPLATE_ROWS,
                )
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
              Arrastra tu archivo aquí o pulsa <strong>Subir archivo Excel o CSV</strong> (máx. 5
              MB).
            </small>
          )}
          {busy && !preview && (
            <small className="personal-muted">Leyendo tu archivo…</small>
          )}
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {/* Step 2: Clean Preview (Advanced mapping tucked neatly behind toggle) */}
        {preview && !result && (
          <div className="excel-preview">
            {preview.sheets.length > 1 && (
              <div className="excel-sheet-bar">
                <label className="personal-field" style={{ maxWidth: 300 }}>
                  Hoja de Excel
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

            {preview.needsNameMapping ? (
              <>
                <div className="excel-quick-name-box">
                  <div className="athlete-warn-pill">
                    <AlertTriangle size={16} />
                    <span>
                      Elige qué columna de tu archivo tiene el <strong>Nombre</strong> de tus
                      clientes:
                    </span>
                  </div>
                  <div className="excel-quick-name-row">
                    <label className="personal-field" style={{ flex: '1 1 220px' }}>
                      Columna de Nombre *
                      <select
                        value={mapping.name ?? ''}
                        disabled={busy}
                        onChange={(e) => updateColumn('name', e.target.value)}
                      >
                        <option value="">Selecciona una columna…</option>
                        {preview.headers.map((h, idx) => (
                          <option key={`${h}-${idx}`} value={idx}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => setShowAdvancedMapping((v) => !v)}
                    >
                      <SlidersHorizontal size={14} />{' '}
                      {showAdvancedMapping ? 'Ocultar más columnas' : 'Configurar más columnas'}
                    </button>
                  </div>
                </div>

                {showAdvancedMapping && (
                  <div className="excel-mapping-grid">
                    {FIELD_LABELS.map(([key, label]) => (
                      <label key={key} className="personal-field">
                        {label}
                        <select
                          value={mapping[key] ?? ''}
                          disabled={busy}
                          onChange={(e) => updateColumn(key, e.target.value)}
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
                )}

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
              </>
            ) : (
              <>
                <div className="excel-summary-bar">
                  <div className="excel-summary-left">
                    <span className="badge green">
                      <CheckCircle2 size={13} /> {preview.validRows.length} cliente(s) listos
                    </span>
                    {preview.errors.length > 0 && (
                      <span className="badge amber">
                        {preview.errors.length} fila(s) omitidas
                      </span>
                    )}
                    {detectedSummary.length > 0 && (
                      <small className="personal-muted">
                        Columnas: {detectedSummary.join(' · ')}
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="excel-adjust-btn"
                    onClick={() => setShowAdvancedMapping((v) => !v)}
                  >
                    <SlidersHorizontal size={14} />
                    <span>Ajustar columnas</span>
                    {showAdvancedMapping ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>

                {showAdvancedMapping && (
                  <div className="excel-mapping-panel">
                    <div className="excel-mapping-grid">
                      {FIELD_LABELS.map(([key, label]) => (
                        <label key={key} className="personal-field">
                          {label}
                          <select
                            value={mapping[key] ?? ''}
                            disabled={busy}
                            onChange={(e) => updateColumn(key, e.target.value)}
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
                  </div>
                )}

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
                        <th>ID</th>
                        <th>Nombre</th>
                        <th>Plan</th>
                        <th>Vencimiento</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.validRows.slice(0, 15).map((r: ParsedImportRow) => (
                        <tr key={`${r.rowNumber}-${r.name}`}>
                          <td>
                            <code>{r.accessCode || 'Auto'}</code>
                          </td>
                          <td>
                            <strong>{r.name}</strong>
                            {r.warning && <small className="excel-row-warn">{r.warning}</small>}
                          </td>
                          <td>{r.planName || 'Sin plan'}</td>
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
                    Mostrando 15 de {preview.validRows.length} clientes listos.
                  </small>
                )}

                <label className="athlete-checkbox">
                  <input
                    type="checkbox"
                    checked={updateExisting}
                    onChange={(e) => setUpdateExisting(e.target.checked)}
                  />
                  <span>Si un cliente ya existe, actualizar sus datos y vencimiento</span>
                </label>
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
                  : `Importar ${preview.validRows.length} cliente(s)`}
              </button>
              <button type="button" className="button secondary" onClick={resetAndClose}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Done */}
        {result && (
          <div className="excel-result">
            <div className="excel-result-banner">
              <CheckCircle2 size={24} />
              <div>
                <strong>{result.message}</strong>
                <small>
                  Nuevos: {result.created} · Actualizados: {result.updated} · Membresías:{' '}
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
                    downloadCsvExcel(
                      'codigos-acceso-gymia.csv',
                      ['ID', 'Nombre', 'Vencimiento', 'Acción'],
                      result.imported.map((item) => [
                        item.accessCode,
                        item.name,
                        item.endsAt ? new Date(item.endsAt).toLocaleDateString('es-MX') : '',
                        item.action === 'created' ? 'Nuevo' : 'Actualizado',
                      ]),
                    )
                  }
                >
                  <Download size={16} /> Descargar lista con códigos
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

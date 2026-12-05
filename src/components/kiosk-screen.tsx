'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Delete,
  Dumbbell,
  Keyboard,
  LogOut,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';

type KioskOutcome = {
  ok: boolean;
  outcome:
    | 'ENTER_OK'
    | 'ENTER_WARNING'
    | 'EXIT_OK'
    | 'DENIED'
    | 'NOT_FOUND'
    | 'ALREADY_INSIDE'
    | 'NO_OPEN_VISIT'
    | 'WRONG_BRANCH';
  direction?: 'ENTER' | 'EXIT';
  memberName?: string;
  accessCode?: string | null;
  avatarUrl?: string | null;
  planName?: string | null;
  endsFormatted?: string;
  daysLeft?: number;
  durationMinutes?: number;
  warning?: string | null;
  title: string;
  message: string;
  timestamp: string;
};

function playTone(kind: 'ok' | 'warn' | 'deny') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const beep = (freq: number, start: number, dur: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.12;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    if (kind === 'ok') {
      beep(660, 0, 0.12);
      beep(880, 0.12, 0.16);
    } else if (kind === 'warn') {
      beep(587, 0, 0.14);
      beep(587, 0.18, 0.14);
    } else {
      beep(240, 0, 0.25, 'sawtooth');
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function KioskScreen() {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [branchId, setBranchId] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'AUTO' | 'ENTER' | 'EXIT'>('AUTO');
  const [soundOn, setSoundOn] = useState(true);
  const [showKeypad, setShowKeypad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<KioskOutcome | null>(null);
  const [recentLog, setRecentLog] = useState<KioskOutcome[]>([]);
  const [clock, setClock] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadWorkspace = useCallback(async () => {
    const res = await fetch('/api/workspace', { cache: 'no-store' });
    const data = await res.json();
    if (res.status === 401) {
      window.location.assign('/login');
      return;
    }
    if (!res.ok) {
      setError(data.error || 'No se pudo cargar el kiosco.');
      return;
    }
    if (!['OWNER', 'RECEPTION'].includes(data.context.role)) {
      setError('El modo kiosco solo está disponible para cuentas de dueño o recepción.');
      return;
    }
    setWorkspace(data);
    setBranchId((old) =>
      data.branches.some((b: { id: string }) => b.id === old) ? old : data.branches[0]?.id || '',
    );
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Keep keyboard focus locked onto the code input so members only type & hit Enter
  useEffect(() => {
    const focusInput = () => {
      if (document.activeElement?.tagName !== 'SELECT') {
        inputRef.current?.focus();
      }
    };
    focusInput();
    window.addEventListener('click', focusInput);
    return () => window.removeEventListener('click', focusInput);
  }, [workspace]);

  const submitCode = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean || !workspace || !branchId || busy) return;
    setBusy(true);
    setError('');
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);

    try {
      const res = await fetch('/api/operations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': workspace.tenant.id,
        },
        body: JSON.stringify({
          action: 'visit.kiosk',
          input: { code: clean, branchId, mode },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al validar acceso.');

      const entry: KioskOutcome = {
        ...data,
        timestamp: new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setResult(entry);
      setRecentLog((prev) => [entry, ...prev].slice(0, 6));
      setCode('');

      if (soundOn) {
        if (entry.outcome === 'ENTER_WARNING') playTone('warn');
        else if (entry.ok) playTone('ok');
        else playTone('deny');
      }

      if (entry.ok) void loadWorkspace();

      resetTimerRef.current = setTimeout(() => {
        setResult(null);
      }, 6000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo procesar el registro.');
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  if (error && !workspace) {
    return (
      <main className="kiosk-shell">
        <div className="kiosk-card">
          <h1>Kiosco de acceso</h1>
          <p className="form-error">{error}</p>
          <Link className="button primary" href="/">
            <ArrowLeft size={17} /> Volver
          </Link>
        </div>
      </main>
    );
  }

  if (!workspace) {
    return (
      <main className="kiosk-shell">
        <div className="kiosk-card">
          <Activity size={34} />
          <h2>Preparando kiosco de acceso…</h2>
        </div>
      </main>
    );
  }

  const occupancy = workspace.occupancy.find((o) => o.branchId === branchId)?._count._all || 0;
  const tone = !result
    ? 'idle'
    : result.outcome === 'ENTER_WARNING'
      ? 'warn'
      : result.outcome === 'EXIT_OK'
        ? 'exit'
        : result.ok
          ? 'ok'
          : 'deny';

  return (
    <main
      className={`kiosk-shell tone-${tone}`}
      style={{ '--accent': workspace.tenant.color } as React.CSSProperties}
    >
      <header className="kiosk-top">
        <div className="kiosk-brand">
          {workspace.tenant.logoUrl ? (
            <img src={workspace.tenant.logoUrl} alt="" className="kiosk-logo" />
          ) : (
            <span className="kiosk-logo-fallback">
              <Dumbbell size={22} />
            </span>
          )}
          <div>
            <strong>{workspace.tenant.name}</strong>
            <small>Control de acceso por ID corto o @usuario</small>
          </div>
        </div>

        <div className="kiosk-controls">
          <span className="kiosk-pill">
            <Users size={15} /> {occupancy} dentro
          </span>
          <span className="kiosk-clock">{clock}</span>
          {workspace.branches.length > 1 && (
            <select
              aria-label="Sucursal"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {workspace.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="icon-button"
            title={showKeypad ? 'Ocultar teclado en pantalla' : 'Mostrar teclado en pantalla'}
            onClick={() => setShowKeypad((v) => !v)}
          >
            <Keyboard size={18} />
          </button>
          <button
            type="button"
            className="icon-button"
            title={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}
            onClick={() => setSoundOn((v) => !v)}
          >
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <Link className="button secondary small" href="/">
            <ArrowLeft size={15} /> Panel
          </Link>
        </div>
      </header>

      <section className="kiosk-main">
        <div className="kiosk-card">
          <div className="kiosk-mode-bar" role="group" aria-label="Modo de registro">
            {(
              [
                ['AUTO', 'Automático (Entrada / Salida)'],
                ['ENTER', 'Solo Entrada'],
                ['EXIT', 'Solo Salida'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                className={mode === m ? 'active' : ''}
                onClick={() => {
                  setMode(m);
                  inputRef.current?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <form
            className="kiosk-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitCode(code);
            }}
          >
            <label htmlFor="kiosk-code-input">
              Escribe tu número de ID o @usuario y presiona Enter
            </label>
            <div className="kiosk-input-row">
              <input
                ref={inputRef}
                id="kiosk-code-input"
                type="text"
                autoComplete="off"
                autoFocus
                placeholder="Ej. 1001 o @mariana"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (result) setResult(null);
                }}
              />
              <button className="button primary kiosk-submit" disabled={busy || !code.trim()}>
                {busy ? 'Validando…' : 'Registrar'}
              </button>
            </div>
          </form>

          {showKeypad && (
            <div className="kiosk-keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => {
                    if (digit === 'C') setCode('');
                    else setCode((prev) => prev + digit);
                    inputRef.current?.focus();
                  }}
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                aria-label="Borrar"
                onClick={() => {
                  setCode((prev) => prev.slice(0, -1));
                  inputRef.current?.focus();
                }}
              >
                <Delete size={20} />
              </button>
            </div>
          )}

          {error && (
            <div className="kiosk-feedback deny" role="alert">
              <XCircle size={40} />
              <div>
                <strong>Error</strong>
                <p>{error}</p>
              </div>
            </div>
          )}

          {result ? (
            <div className={`kiosk-feedback ${tone}`} role="status" aria-live="assertive">
              <div className="kiosk-feedback-icon">
                {result.avatarUrl ? (
                  <img
                    src={result.avatarUrl}
                    alt={result.memberName || 'Foto del socio'}
                    className="kiosk-member-photo"
                  />
                ) : (
                  <>
                    {tone === 'ok' && <CheckCircle2 size={54} />}
                    {tone === 'warn' && <AlertTriangle size={54} />}
                    {tone === 'exit' && <LogOut size={50} />}
                    {tone === 'deny' && <XCircle size={54} />}
                  </>
                )}
              </div>
              <div className="kiosk-feedback-body">
                <h1>{result.title}</h1>
                {result.memberName && (
                  <span className="kiosk-member-tag">
                    {result.memberName}
                    {result.accessCode ? ` · ID ${result.accessCode}` : ''}
                    {result.planName ? ` · ${result.planName}` : ''}
                  </span>
                )}
                <p>{result.message}</p>
                {result.warning && (
                  <div className="kiosk-expiry-alert">
                    <AlertTriangle size={20} />
                    <strong>
                      {result.warning}
                      {result.endsFormatted ? ` (vence el ${result.endsFormatted})` : ''}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="kiosk-idle-hint">
              <p>
                Listo para recibir el siguiente registro. El sistema detecta automáticamente si es{' '}
                <strong>entrada</strong> o <strong>salida</strong> y avisa cuando faltan 5 días o
                menos para renovar membresía.
              </p>
            </div>
          )}
        </div>

        {recentLog.length > 0 && (
          <aside className="kiosk-recent">
            <span className="eyebrow">ÚLTIMOS REGISTROS EN ESTA PANTALLA</span>
            <div>
              {recentLog.map((item, idx) => (
                <div key={idx} className="kiosk-recent-item">
                  <strong>{item.memberName || item.title}</strong>
                  <span>
                    {item.direction === 'EXIT'
                      ? 'Salida'
                      : item.ok
                        ? item.warning
                          ? `Entrada (vence en ${item.daysLeft}d)`
                          : 'Entrada'
                        : 'Denegado'}{' '}
                    · {item.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </section>
    </main>
  );
}

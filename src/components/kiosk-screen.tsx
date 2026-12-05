'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Delete,
  Dumbbell,
  Fingerprint,
  Keyboard,
  Lock,
  LogOut,
  Nfc,
  QrCode,
  Snowflake,
  Sparkles,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';
import { QrScanner } from './qr-scanner';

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
  motivation?: string | null;
  title: string;
  message: string;
  timestamp: string;
};

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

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
      gain.gain.value = 0.11;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    if (kind === 'ok') {
      beep(659.25, 0, 0.12);
      beep(880, 0.12, 0.15);
      beep(1046.5, 0.25, 0.2);
    } else if (kind === 'warn') {
      beep(587.33, 0, 0.14);
      beep(587.33, 0.18, 0.16);
    } else {
      beep(240, 0, 0.26, 'sawtooth');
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
  const [showQr, setShowQr] = useState(false);
  const [sensorNotice, setSensorNotice] = useState('');
  const [nfcActive, setNfcActive] = useState(false);
  const [holidaySnowEnabled, setHolidaySnowEnabled] = useState(() => new Date().getMonth() === 11);
  const [snowBurstKey, setSnowBurstKey] = useState(0);

  // PIN Lock state
  const [locked, setLocked] = useState(false);
  const [pinModal, setPinModal] = useState<'set' | 'unlock' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<KioskOutcome | null>(null);
  const [recentLog, setRecentLog] = useState<KioskOutcome[]>([]);
  const [clock, setClock] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const scanLockRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const snowflakes = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        id: i,
        left: `${(i * 3.1 + (i % 5) * 4.3) % 98}%`,
        delay: `${(i % 7) * 0.35}s`,
        duration: `${3.6 + (i % 5) * 0.75}s`,
        size: `${11 + (i % 4) * 5}px`,
        opacity: 0.45 + (i % 4) * 0.14,
      })),
    [],
  );

  const lockStorageKey = workspace ? `gymia_kiosk_pin_${workspace.tenant.id}` : '';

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
    try {
      const savedHash = localStorage.getItem(`gymia_kiosk_pin_${data.tenant.id}`);
      if (savedHash) setLocked(true);
    } catch {
      // Ignore storage access errors
    }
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

  // Warn before accidentally closing/leaving while kiosk is PIN-locked
  useEffect(() => {
    if (!locked) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [locked]);

  // Keep keyboard focus locked onto the code input unless PIN modal or select is active
  useEffect(() => {
    const focusInput = () => {
      if (pinModal || showQr || result) return;
      if (document.activeElement?.tagName !== 'SELECT') {
        inputRef.current?.focus();
      }
    };
    focusInput();
    window.addEventListener('click', focusInput);
    return () => window.removeEventListener('click', focusInput);
  }, [workspace, pinModal, showQr, result]);

  const dismissResult = useCallback(() => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setResult(null);
    setTimeout(() => {
      if (!pinModal && !showQr) inputRef.current?.focus();
    }, 40);
  }, [pinModal, showQr]);

  // Allow instant dismissal of full-screen welcome overlay with Enter or Escape
  useEffect(() => {
    if (!result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        dismissResult();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [result, dismissResult]);

  const submitCode = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim();
      if (!clean || !workspace || !branchId || busy) return;
      setBusy(true);
      setError('');
      setSensorNotice('');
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

        if (entry.ok && holidaySnowEnabled) {
          setSnowBurstKey((k) => k + 1);
        }

        if (soundOn) {
          if (entry.outcome === 'ENTER_WARNING') playTone('warn');
          else if (entry.ok) playTone('ok');
          else playTone('deny');
        }

        if (entry.ok) void loadWorkspace();

        const autoCloseMs = entry.warning ? 8000 : 5800;
        resetTimerRef.current = setTimeout(() => {
          setResult(null);
          setTimeout(() => {
            if (!pinModal && !showQr) inputRef.current?.focus();
          }, 40);
        }, autoCloseMs);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo procesar el registro.');
      } finally {
        setBusy(false);
        setTimeout(() => {
          if (!pinModal && !showQr) inputRef.current?.focus();
        }, 50);
      }
    },
    [workspace, branchId, busy, mode, holidaySnowEnabled, soundOn, loadWorkspace, pinModal, showQr],
  );

  const handleQrScan = useCallback(
    (text: string) => {
      if (scanLockRef.current) return;
      scanLockRef.current = true;
      setShowQr(false);
      void submitCode(text).finally(() => {
        setTimeout(() => {
          scanLockRef.current = false;
        }, 1800);
      });
    },
    [submitCode],
  );

  const startWebNfc = async () => {
    setSensorNotice('');
    const win = window as unknown as {
      NDEFReader?: new () => {
        scan: () => Promise<void>;
        onreading: ((event: { serialNumber?: string; message?: { records?: { data?: DataView }[] } }) => void) | null;
      };
    };
    if (!win.NDEFReader) {
      setSensorNotice(
        'NFC opcional: si conectas un lector NFC USB de escritorio funciona directo en el campo de código; en Android Chrome puedes leer tarjetas acercándolas al equipo.',
      );
      return;
    }
    try {
      const reader = new win.NDEFReader();
      await reader.scan();
      setNfcActive(true);
      setSensorNotice('Lector NFC activo: acerca tu tarjeta o pulsera para registrar entrada.');
      reader.onreading = (event) => {
        let token = event.serialNumber || '';
        const firstRecord = event.message?.records?.[0];
        if (firstRecord?.data) {
          try {
            const decoded = new TextDecoder().decode(firstRecord.data);
            if (decoded.trim()) token = decoded.trim();
          } catch {
            // Keep serialNumber
          }
        }
        if (token) void submitCode(token);
      };
    } catch {
      setSensorNotice(
        'No se pudo activar Web NFC en este navegador. Los lectores NFC USB funcionan automáticamente en el campo de código.',
      );
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!/^\d{4,6}$/.test(pinInput)) {
      setPinError('Ingresa un PIN numérico de 4 a 6 dígitos.');
      return;
    }
    if (pinModal === 'set') {
      if (pinInput !== pinConfirm) {
        setPinError('Los PIN no coinciden.');
        return;
      }
      const hashed = await sha256Hex(`${workspace?.tenant.id}:${pinInput}`);
      try {
        localStorage.setItem(lockStorageKey, hashed);
      } catch {
        // Ignore storage restrictions
      }
      setLocked(true);
      setPinModal(null);
      setPinInput('');
      setPinConfirm('');
      return;
    }
    if (pinModal === 'unlock') {
      const hashed = await sha256Hex(`${workspace?.tenant.id}:${pinInput}`);
      const stored = localStorage.getItem(lockStorageKey);
      if (stored && stored !== hashed) {
        setPinError('PIN incorrecto. Intenta de nuevo.');
        return;
      }
      try {
        localStorage.removeItem(lockStorageKey);
      } catch {
        // Ignore
      }
      setLocked(false);
      setPinModal(null);
      setPinInput('');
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
      {/* Seasonal Christmas Snowfall Overlay on Check-in */}
      {holidaySnowEnabled && snowBurstKey > 0 && result?.ok && (
        <div key={snowBurstKey} className="kiosk-snow-layer kiosk-snow-top" aria-hidden="true">
          {snowflakes.map((flake) => (
            <span
              key={flake.id}
              className="kiosk-snowflake"
              style={{
                left: flake.left,
                animationDelay: flake.delay,
                animationDuration: flake.duration,
                fontSize: flake.size,
                opacity: flake.opacity,
              }}
            >
              ❄
            </span>
          ))}
        </div>
      )}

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
            <small>
              {locked
                ? 'Modo Kiosco bloqueado · Registro de entradas y salidas'
                : 'Control de acceso · @usuario, código corto o QR'}
            </small>
          </div>
        </div>

        <div className="kiosk-controls">
          <span className="kiosk-pill">
            <Users size={15} /> {occupancy} dentro
          </span>
          <span className="kiosk-clock">{clock}</span>

          {!locked && workspace.branches.length > 1 && (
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
            className={`icon-button ${holidaySnowEnabled ? 'kiosk-icon-active' : ''}`}
            title={holidaySnowEnabled ? 'Nieve navideña activa' : 'Activar nieve navideña'}
            onClick={() => setHolidaySnowEnabled((v) => !v)}
          >
            <Snowflake size={18} />
          </button>

          <button
            type="button"
            className="icon-button"
            title={showKeypad ? 'Ocultar teclado táctil' : 'Mostrar teclado táctil'}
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

          {locked ? (
            <button
              type="button"
              className="button secondary small"
              onClick={() => {
                setPinInput('');
                setPinError('');
                setPinModal('unlock');
              }}
            >
              <Unlock size={15} /> Desbloquear
            </button>
          ) : (
            <>
              <button
                type="button"
                className="button secondary small"
                onClick={() => {
                  setPinInput('');
                  setPinConfirm('');
                  setPinError('');
                  setPinModal('set');
                }}
              >
                <Lock size={15} /> Bloquear con PIN
              </button>
              <Link className="button secondary small" href="/">
                <ArrowLeft size={15} /> Panel
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="kiosk-main">
        <div className="kiosk-card">
          {!locked && (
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
          )}

          <form
            className="kiosk-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitCode(code);
            }}
          >
            <label htmlFor="kiosk-code-input">
              Escribe tu @usuario o código corto y presiona Enter
            </label>
            <div className="kiosk-input-row">
              <input
                ref={inputRef}
                id="kiosk-code-input"
                type="text"
                autoComplete="off"
                autoFocus
                placeholder="Ej. @joselin o 1001"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (result) setResult(null);
                }}
              />
              <button className="button primary kiosk-submit" disabled={busy || !code.trim()}>
                {busy ? 'Validando…' : 'Entrar / Salir'}
              </button>
            </div>
          </form>

          {/* Alternative check-in methods: QR (working) + NFC & Huella (optional hardware) */}
          <div className="kiosk-methods-bar" aria-label="Métodos alternativos de acceso">
            <button
              type="button"
              className={`button secondary small ${showQr ? 'kiosk-method-active' : ''}`}
              onClick={() => {
                setShowQr((v) => !v);
                setSensorNotice('');
              }}
            >
              <QrCode size={16} /> {showQr ? 'Cerrar QR' : 'Escanear QR'}
            </button>
            <button
              type="button"
              className={`button secondary small ${nfcActive ? 'kiosk-method-active' : ''}`}
              onClick={() => void startWebNfc()}
            >
              <Nfc size={16} /> {nfcActive ? 'NFC activo' : 'Tarjeta NFC (opcional)'}
            </button>
            <button
              type="button"
              className="button secondary small"
              onClick={() =>
                setSensorNotice(
                  'Lector de huella opcional: listo para conectarse cuando el gimnasio incorpore un lector biométrico compatible.',
                )
              }
            >
              <Fingerprint size={16} /> Huella (opcional)
            </button>
          </div>

          {sensorNotice && (
            <p className="kiosk-sensor-note" role="status">
              {sensorNotice}
            </p>
          )}

          {showQr && (
            <div className="kiosk-qr-box">
              <QrScanner onScan={handleQrScan} />
            </div>
          )}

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

          <div className="kiosk-idle-hint">
            <p>
              {holidaySnowEnabled ? '❄️ Felices fiestas · ' : ''}
              Escribe tu <strong>@usuario</strong>, tu <strong>código corto</strong> o escanea tu{' '}
              <strong>QR</strong>. Entrada y salida se detectan en automático.
            </p>
          </div>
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

      {/* Full-Screen Floating Welcome / Expiry / Exit / Denied Overlay */}
      {result && (
        <div
          key={`overlay-${result.timestamp}-${result.memberName || result.title}`}
          className={`kiosk-fullscreen-overlay tone-${tone}`}
          role="dialog"
          aria-modal="true"
          aria-live="assertive"
          onClick={dismissResult}
        >
          <div className="kiosk-fullscreen-card" onClick={(e) => e.stopPropagation()}>
            <div className={`kiosk-fs-avatar tone-${tone}`}>
              {result.avatarUrl ? (
                <img
                  src={result.avatarUrl}
                  alt={result.memberName || 'Foto del socio'}
                  className="kiosk-fs-photo"
                />
              ) : (
                <>
                  {tone === 'ok' && <CheckCircle2 size={72} />}
                  {tone === 'warn' && <AlertTriangle size={72} />}
                  {tone === 'exit' && <LogOut size={66} />}
                  {tone === 'deny' && <XCircle size={72} />}
                </>
              )}
            </div>

            <span className={`kiosk-fs-status-pill tone-${tone}`}>
              {result.direction === 'EXIT'
                ? 'SALIDA REGISTRADA'
                : tone === 'warn'
                  ? 'ENTRADA AUTORIZADA · AVISO IMPORTANTE'
                  : result.ok
                    ? 'ACCESO AUTORIZADO'
                    : 'ACCESO DENEGADO'}
            </span>

            <h1 className="kiosk-fs-title">{result.title}</h1>

            {result.motivation && (
              <p className="kiosk-fs-motivation">
                <Sparkles size={20} />
                <span>{result.motivation}</span>
              </p>
            )}

            {result.memberName && (
              <div className="kiosk-fs-member-meta">
                <strong>{result.memberName}</strong>
                {result.accessCode && <span>ID {result.accessCode}</span>}
                {result.planName && <span>{result.planName}</span>}
              </div>
            )}

            <p className="kiosk-fs-message">{result.message}</p>

            {result.warning && (
              <div className="kiosk-fs-warning-box" role="alert">
                <AlertTriangle size={28} />
                <div>
                  <strong>{result.warning}</strong>
                  {result.endsFormatted && (
                    <small>Fecha de vencimiento: {result.endsFormatted}</small>
                  )}
                </div>
              </div>
            )}

            <div className="kiosk-fs-footer">
              <div className="kiosk-fs-countdown">
                <div
                  className="kiosk-fs-countdown-bar"
                  style={{ animationDuration: result.warning ? '8s' : '5.8s' }}
                />
              </div>
              <button type="button" className="button primary kiosk-fs-btn" onClick={dismissResult}>
                Listo · Siguiente persona
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PIN Lock / Unlock Modal */}
      {pinModal && (
        <div
          className="athlete-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPinModal(null);
          }}
        >
          <section className="athlete-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="icon-button athlete-modal-close"
              aria-label="Cerrar"
              onClick={() => setPinModal(null)}
            >
              <X size={20} />
            </button>
            <span className="eyebrow">SEGURIDAD DEL KIOSCO</span>
            <h2>
              {pinModal === 'set' ? 'Bloquear pantalla con PIN' : 'Desbloquear pantalla Kiosco'}
            </h2>
            <p className="personal-muted">
              {pinModal === 'set'
                ? 'Crea un PIN numérico (4 a 6 dígitos). Mientras esté bloqueada, los socios no podrán salir hacia el panel administrativo.'
                : 'Ingresa el PIN de dueño/recepción para volver a habilitar los controles y salir al panel.'}
            </p>
            <form
              className="personal-form"
              style={{ width: '100%' }}
              onSubmit={(e) => void handlePinSubmit(e)}
            >
              <label className="personal-field">
                PIN (4 a 6 números)
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  required
                />
              </label>
              {pinModal === 'set' && (
                <label className="personal-field">
                  Confirmar PIN
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                  />
                </label>
              )}
              {pinError && (
                <p className="form-error" role="alert">
                  {pinError}
                </p>
              )}
              <button className="button primary wide">
                {pinModal === 'set' ? <Lock size={16} /> : <Unlock size={16} />}
                {pinModal === 'set' ? 'Activar bloqueo' : 'Desbloquear kiosco'}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Activity, Eye, EyeOff } from 'lucide-react';
import { authClient } from '@/lib/auth-client';

export function AuthForm({
  register = false,
  gymOwner = false,
}: {
  register?: boolean;
  gymOwner?: boolean;
}) {
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [verificationUrl, setVerificationUrl] = useState(''),
    [showPassword, setShowPassword] = useState(false),
    [busy, setBusy] = useState(false);

  async function buildHashedVerifyUrl(email: string, next?: '/setup-gym') {
    try {
      const r = await fetch('/api/url/verify-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ...(next ? { next } : {}) }),
      });
      const res = await r.json();
      if (r.ok && res.url) return String(res.url);
    } catch {
      // Fallback to verify page without exposing email
    }
    return '/verify-account';
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    setVerificationUrl('');
    const data = new FormData(e.currentTarget);
    try {
      const email = String(data.get('email') || '').trim().toLowerCase();
      const password = String(data.get('password') || '');
      let cleanedPhone = '';
      if (register) {
        cleanedPhone = String(data.get('phoneNumber') || '')
          .trim()
          .replace(/[\s()-]/g, '');
        if (!/^\+[1-9][0-9]{7,14}$/.test(cleanedPhone)) {
          setError(
            'Escribe tu teléfono con signo + y código de país (ejemplo: +52 55 1234 5678).',
          );
          setBusy(false);
          return;
        }
      }
      const result = register
        ? await authClient.signUp.email({
            email,
            password,
            name: String(data.get('name') || '').trim(),
            phoneNumber: cleanedPhone,
            callbackURL: '/verify-account',
          } as never)
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        if (!register && result.error.status === 403) {
          setVerificationUrl(await buildHashedVerifyUrl(email));
        }
        setError(
          register
            ? 'No se pudo crear la cuenta. Revisa los datos o intenta iniciar sesión.'
            : result.error.status === 403
              ? 'Confirma tu correo desde el mensaje que te enviamos y vuelve a iniciar sesión.'
              : 'Correo o contraseña incorrectos.',
        );
        return;
      }
      if (register) {
        const nextUrl = await buildHashedVerifyUrl(email, gymOwner ? '/setup-gym' : undefined);
        window.location.assign(nextUrl);
        return;
      }
      window.location.assign('/');
    } catch {
      setError('No se pudo conectar. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-brand">
        <Link href="/" className="brand">
          <span className="brand-symbol">
            <Activity size={25} />
          </span>
          gymia<span className="brand-dot">.</span>
        </Link>
        <div>
          <span className="eyebrow">
            {gymOwner ? 'EL ESPACIO DETRÁS DE TU GIMNASIO' : 'TU APP DE ENTRENAMIENTO PERSONAL'}
          </span>
          {gymOwner ? (
            <>
              <h1>
                Más movimiento.
                <br />
                <em>Todo en orden.</em>
              </h1>
              <p>Tu equipo, tus clientes, accesos por código y ventas en un mismo lugar.</p>
              <div className="auth-lines">
                <span>01 / Recibe</span>
                <span>02 / Administra</span>
                <span>03 / Crece</span>
              </div>
            </>
          ) : (
            <>
              <h1>
                Entrena mejor.
                <br />
                <em>A tu ritmo.</em>
              </h1>
              <p>
                Lleva tus rutinas, entrenamientos, macros y asistencias — úsala hoy aunque tu
                gimnasio todavía no esté en Gymia.
              </p>
              <div className="auth-lines">
                <span>01 / Rutinas</span>
                <span>02 / Nutrición</span>
                <span>03 / Progreso</span>
              </div>
            </>
          )}
        </div>
        <small>
          {gymOwner
            ? 'HECHO PARA EL RITMO DE TU GIMNASIO'
            : 'GRATIS PARA ENTRENAR · CON O SIN GIMNASIO REGISTRADO'}
        </small>
      </section>
      <section className="auth-content">
        <div className="auth-card">
          <span className="eyebrow">BIENVENIDO A GYMIA</span>
          <h2>
            {register
              ? gymOwner
                ? 'Registra tu gimnasio'
                : 'Crea tu cuenta gratis'
              : 'Qué gusto verte'}
          </h2>
          <p>
            {register
              ? gymOwner
                ? 'Paso 1 de 2. Crea tu cuenta de dueño; después configurarás tu gimnasio y podrás importar tu lista de clientes.'
                : 'Empieza a registrar tus rutinas, comidas y visitas al gym. Si tu gimnasio usa Gymia, podrás vincular tu cuenta cuando quieras.'
              : 'Inicia sesión para ver tus rutinas, comidas y progreso de hoy.'}
          </p>
          <form onSubmit={submit}>
            {register && (
              <label>
                Nombre completo
                <input
                  name="name"
                  required
                  minLength={2}
                  autoComplete="name"
                  placeholder="Tu nombre"
                />
              </label>
            )}
            {register && (
              <label>
                Teléfono móvil con código de país
                <input
                  type="tel"
                  name="phoneNumber"
                  required
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+52 55 1234 5678"
                />
                <small className="muted">
                  Incluye el + y lada de país (puedes escribir con o sin espacios).
                </small>
              </label>
            )}
            <label>
              Correo electrónico
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="tu@correo.com"
              />
            </label>
            <label>
              Contraseña
              <div className="password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={12}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  placeholder={register ? 'Al menos 12 caracteres' : 'Tu contraseña'}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {verificationUrl && (
              <Link className="text-button" href={verificationUrl}>
                Ir a verificar mi correo
              </Link>
            )}
            {notice && (
              <p className="form-success" role="status">
                {notice}
              </p>
            )}
            <button className="button primary wide" disabled={busy}>
              {busy
                ? 'Un momento…'
                : register
                  ? gymOwner
                    ? 'Crear cuenta de dueño'
                    : 'Crear cuenta'
                  : 'Entrar'}
              <ArrowRight size={18} />
            </button>
          </form>
          {!register && (
            <div className="personal-signup-callout">
              <div>
                <span className="eyebrow">PARA QUIEN ENTRENA</span>
                <h3>¿Primera vez en Gymia?</h3>
                <p>
                  Crea tu espacio personal gratis: rutinas, cronómetro, macros y visitas al gym,
                  aunque tu gimnasio no esté registrado.
                </p>
              </div>
              <Link href="/register" className="button primary wide">
                Crear cuenta personal <ArrowRight size={18} />
              </Link>
            </div>
          )}
          {!gymOwner && (
            <div className="gym-signup">
              <h3>¿Administras un gimnasio?</h3>
              <p>Registra tu gimnasio para gestionar clientes, accesos por teclado y ventas.</p>
              <Link href="/register?gym=1" className="button secondary wide">
                Registrar mi gimnasio <ArrowRight size={18} />
              </Link>
            </div>
          )}
          {register && (
            <p className="auth-switch">
              ¿Ya tienes cuenta? <Link href="/login">Inicia sesión</Link>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

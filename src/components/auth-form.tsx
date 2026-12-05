'use client';
import { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  UserRound,
} from 'lucide-react';
import { authClient } from '@/lib/auth-client';

export function AuthForm({
  register = false,
  portal = 'user',
}: {
  register?: boolean;
  portal?: 'user' | 'gym';
}) {
  const isGym = portal === 'gym';
  const [error, setError] = useState(''),
    [wrongPortalHref, setWrongPortalHref] = useState(''),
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
    setWrongPortalHref('');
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
        const nextUrl = await buildHashedVerifyUrl(email, isGym ? '/setup-gym' : undefined);
        window.location.assign(nextUrl);
        return;
      }

      // Strictly verify that this account belongs to the requested portal (user vs gym)
      const checkRes = await fetch(`/api/auth/portal-check?portal=${portal}`, {
        cache: 'no-store',
      });
      const check = (await checkRes.json()) as {
        allowed?: boolean;
        destination?: string;
        redirectTo?: string;
        error?: string;
      };
      if (!checkRes.ok || !check.allowed) {
        await authClient.signOut();
        setError(
          check.error ||
            'Esta cuenta no corresponde a este portal. Usa el acceso correcto para tu perfil.',
        );
        if (check.redirectTo) setWrongPortalHref(check.redirectTo);
        return;
      }

      window.location.assign(check.destination || (isGym ? '/gym' : '/personal'));
    } catch {
      setError('No se pudo conectar. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-brand">
        <div className="auth-brand-top">
          <Link href="/" className="brand">
            <span className="brand-symbol">
              <Activity size={25} />
            </span>
            gymia<span className="brand-dot">.</span>
          </Link>
          <Link href="/" className="ios-utility-pill">
            <ArrowLeft size={14} /> Inicio
          </Link>
        </div>
        <div>
          <span className="eyebrow">
            {isGym ? 'PORTAL PARA GIMNASIOS Y DUEÑOS' : 'PORTAL PARA USUARIOS Y ATLETAS'}
          </span>
          {isGym ? (
            <>
              <h1>
                Administra tu gym.
                <br />
                <em>Sin complicaciones.</em>
              </h1>
              <p>
                Importa clientes desde Excel, activa la pantalla Kiosco con bloqueo PIN, controla la
                caja por turno y ve entradas y salidas de dinero al instante.
              </p>
              <div className="auth-lines">
                <span>01 / Kiosco PIN</span>
                <span>02 / Caja por turno</span>
                <span>03 / Excel y QR</span>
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
                Lleva tus rutinas, comidas con macros automáticos, Coach GymIA, tu QR y tu @usuario
                único — úsala hoy aunque tu gimnasio aún no esté en Gymia.
              </p>
              <div className="auth-lines">
                <span>01 / Rutinas</span>
                <span>02 / Nutrición</span>
                <span>03 / Tu @usuario y QR</span>
              </div>
            </>
          )}
        </div>
        <small>
          {isGym
            ? 'ACCESO EXCLUSIVO PARA DUEÑOS, RECEPCIÓN Y ENTRENADORES'
            : 'ACCESO EXCLUSIVO PARA USUARIOS · CON O SIN GIMNASIO REGISTRADO'}
        </small>
      </section>

      <section className="auth-content">
        <div className="auth-card">
          <div className="auth-portal-badge">
            {isGym ? <Building2 size={15} /> : <UserRound size={15} />}
            <span>{isGym ? 'Acceso Dueños y Personal' : 'Acceso Usuarios / Atletas'}</span>
          </div>
          <h2>
            {register
              ? isGym
                ? 'Registra tu gimnasio'
                : 'Crea tu cuenta de usuario'
              : isGym
                ? 'Panel de tu gimnasio'
                : 'Qué gusto verte'}
          </h2>
          <p>
            {register
              ? isGym
                ? 'Paso 1 de 2. Crea tu cuenta de dueño; enseguida darás nombre a tu gimnasio y podrás importar tu lista de Excel.'
                : 'Crea tu cuenta personal gratis para rutinas, nutrición, Coach GymIA y visitas al gym.'
              : isGym
                ? 'Inicia sesión con tu cuenta de Dueño, Recepcionista o Entrenador.'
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
            {wrongPortalHref && (
              <Link className="button secondary wide" href={wrongPortalHref}>
                {isGym ? 'Ir al acceso de Usuarios' : 'Ir al acceso de Gimnasios'}{' '}
                <ArrowRight size={16} />
              </Link>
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
                  ? isGym
                    ? 'Crear cuenta de dueño'
                    : 'Crear cuenta gratis'
                  : isGym
                    ? 'Entrar a mi gimnasio'
                    : 'Entrar a mi app'}
              <ArrowRight size={18} />
            </button>
          </form>

          {register ? (
            <p className="auth-switch">
              ¿Ya tienes cuenta?{' '}
              <Link href={isGym ? '/gimnasio/login' : '/login'}>Inicia sesión aquí</Link>
            </p>
          ) : (
            <div className="personal-signup-callout">
              <div>
                <span className="eyebrow">{isGym ? 'NUEVO GIMNASIO' : '¿PRIMERA VEZ AQUÍ?'}</span>
                <h3>{isGym ? '¿Aún no registras tu gimnasio?' : 'Crea tu cuenta gratis'}</h3>
                <p>
                  {isGym
                    ? 'Empieza gratis hoy, importa tus clientes de Excel y activa tu pantalla Kiosco.'
                    : 'Guarda tus rutinas, macros, foto de perfil y visitas al gym, con o sin gimnasio registrado.'}
                </p>
              </div>
              <Link
                href={isGym ? '/gimnasio/registro' : '/register'}
                className="button secondary wide"
              >
                {isGym ? 'Registrar mi gimnasio' : 'Crear cuenta personal'}{' '}
                <ArrowRight size={17} />
              </Link>
            </div>
          )}

          <p className="auth-switch">
            {isGym ? (
              <>
                ¿Eres usuario o atleta? <Link href="/login">Entra en Acceso Usuarios</Link>
              </>
            ) : (
              <>
                ¿Eres dueño o trabajas en un gym?{' '}
                <Link href="/gimnasio/login">Entra en Acceso Gimnasios</Link>
              </>
            )}
          </p>
        </div>
      </section>
    </main>
  );
}

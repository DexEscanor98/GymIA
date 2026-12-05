'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { authClient } from '@/lib/auth-client';

export function SuperAdminLoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');

    try {
      const res = await authClient.signIn.email({ email, password });
      if (res.error) {
        setError('Correo o contraseña incorrectos.');
        return;
      }

      const checkRes = await fetch('/api/auth/portal-check?portal=admin', { cache: 'no-store' });
      const check = (await checkRes.json()) as { allowed?: boolean; error?: string };
      if (!checkRes.ok || !check.allowed) {
        await authClient.signOut();
        setError(check.error || 'Esta cuenta no tiene permisos de Super Admin.');
        return;
      }

      window.location.assign('/admin');
    } catch {
      setError('No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="sa-login-shell">
      <div className="sa-login-card">
        <div className="sa-login-badge">
          <ShieldCheck size={16} /> ACCESO RESTRINGIDO · SUPER ADMIN
        </div>
        <h1>
          Centro de Control <em>GymIA</em>
        </h1>
        <p className="sa-login-sub">
          Panel exclusivo del dueño de la plataforma para supervisar gimnasios, dueños, usuarios,
          membresías activas y suscripciones.
        </p>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <form className="stack" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field">
            Correo de Super Admin
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="tu-correo@dominio.com"
            />
          </label>
          <label className="field">
            Contraseña
            <div className="password-input-wrap">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="password-toggle-btn"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          <button type="submit" className="button primary wide" disabled={busy}>
            {busy ? 'Verificando permisos…' : 'Entrar al Centro de Control'}{' '}
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="sa-login-footer">
          <Link href="/" className="text-button">
            <ArrowLeft size={14} /> Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}

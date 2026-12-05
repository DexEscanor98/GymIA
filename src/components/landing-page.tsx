import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Dumbbell,
  FileSpreadsheet,
  HeartPulse,
  Keyboard,
  Leaf,
  Lock,
  Mail,
  Monitor,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react';
import { saasPlans } from '@/lib/saas-plans';

export function LandingPage() {
  const gymPlans = Object.entries(saasPlans);

  return (
    <div className="landing-page">
      {/* Floating Apple iOS 27 Liquid Glass Navbar */}
      <header className="landing-nav-wrap">
        <div className="landing-nav">
          <Link href="/" className="brand landing-brand">
            <span className="brand-symbol">
              <Activity size={22} />
            </span>
            gymia<span className="brand-dot">.</span>
          </Link>

          <nav className="landing-links" aria-label="Secciones">
            <a href="#atletas">Usuarios</a>
            <a href="#gimnasios">Gimnasios</a>
            <a href="#planes">Planes</a>
            <a href="#contacto">Contacto</a>
          </nav>

          <div className="landing-auth-actions">
            <Link href="/login" className="button secondary small">
              <UserRound size={15} />
              <span>Soy Usuario</span>
            </Link>
            <Link href="/gimnasio/login" className="button primary small">
              <Building2 size={15} />
              <span>Dueño de Gym</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="landing-main">
        {/* Hero */}
        <section className="landing-hero">
          <span className="landing-pill-kicker">
            <Sparkles size={14} /> ECOSISTEMA GYMIA · DOS PORTALES SEPARADOS
          </span>
          <h1>
            Entrena a tu ritmo.
            <br />
            <em>Administra tu gimnasio sin esfuerzo.</em>
          </h1>
          <p className="landing-hero-sub">
            Una plataforma diseñada con estética fluida tipo iOS: app gratuita para quienes entrenan
            (aunque su gimnasio no esté registrado) y sistema profesional con Kiosco PIN, Excel y
            control de caja para dueños de gimnasio.
          </p>
          <div className="landing-hero-ctas">
            <Link href="/register" className="button primary">
              <UserRound size={17} /> Empezar gratis como Usuario <ArrowRight size={17} />
            </Link>
            <Link href="/gimnasio/registro" className="button secondary">
              <Building2 size={17} /> Registrar mi Gimnasio
            </Link>
          </div>

          <div className="landing-dual-preview">
            <article className="landing-glass-card accent-user">
              <div className="landing-card-badge">
                <UserRound size={16} /> Portal exclusivo para Usuarios / Atletas
              </div>
              <h2>Tu app personal de entrenamiento</h2>
              <p>
                Lleva tus rutinas, cronómetro, macros con autocompletado de alimentos, agua diaria,
                Coach GymIA, foto de perfil, ficha médica y tu @usuario único con QR.
              </p>
              <div className="inline-actions">
                <Link href="/login" className="button primary small">
                  Iniciar sesión Usuario <ArrowRight size={15} />
                </Link>
                <Link href="/register" className="button secondary small">
                  Crear cuenta gratis
                </Link>
              </div>
            </article>

            <article className="landing-glass-card accent-gym">
              <div className="landing-card-badge">
                <Building2 size={16} /> Portal exclusivo para Dueños y Personal
              </div>
              <h2>Control total de tu gimnasio</h2>
              <p>
                Importa tu lista de socios desde Excel, activa la pantalla Kiosco bloqueable con
                PIN, revisa entradas y salidas de dinero y separa la caja de cada turno.
              </p>
              <div className="inline-actions">
                <Link href="/gimnasio/login" className="button primary small">
                  Iniciar sesión Gimnasio <ArrowRight size={15} />
                </Link>
                <Link href="/gimnasio/registro" className="button secondary small">
                  Registrar mi gym
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Section 1: Users / Athletes */}
        <section id="atletas" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">PARA QUIEN ENTRENA</span>
            <h2>Todo lo que necesitas, con o sin gimnasio registrado</h2>
            <p>
              Empieza hoy gratis en tu celular. Si tu gimnasio usa Gymia, se conecta al instante con
              tu @usuario o QR.
            </p>
          </div>
          <div className="landing-feature-grid">
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Dumbbell size={20} />
              </span>
              <h3>Rutinas y Modo Entreno</h3>
              <p>
                Crea rutinas con series, repeticiones, peso y descanso, usa plantillas rápidas y
                entrena con cronómetro integrado.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Leaf size={20} />
              </span>
              <h3>Nutrición automática y agua</h3>
              <p>
                Busca un alimento, elige porciones y llena calorías y macros estimados al instante,
                junto con tu contador de hidratación.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Sparkles size={20} />
              </span>
              <h3>Coach GymIA integrado</h3>
              <p>
                Genera tu rutina dentro de Entrenar y tu dieta estimada dentro de Nutrición en un
                toque, guardándolas directo en tu perfil.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <QrCode size={20} />
              </span>
              <h3>Tu @usuario único, QR y foto</h3>
              <p>
                Identifícate más rápido al entrar al gym con tu @usuario irrepetible, tu código QR
                y tu foto de perfil.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <HeartPulse size={20} />
              </span>
              <h3>Ficha médica y de emergencia</h3>
              <p>
                Guarda alergias, tipo de sangre, condiciones o lesiones y contacto de emergencia
                siempre actualizados.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Activity size={20} />
              </span>
              <h3>Registro real de visitas</h3>
              <p>
                Visualiza cuántas veces fuiste al gimnasio hoy y en la semana, tanto con accesos del
                gym como en modo independiente.
              </p>
            </article>
          </div>
        </section>

        {/* Section 2: Gym Owners */}
        <section id="gimnasios" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">PARA DUEÑOS Y RECEPCIÓN</span>
            <h2>Fácil de usar para cualquier edad, potente para tu negocio</h2>
            <p>
              Sin menús complicados ni pantallas encerradas. Todo organizado en 5 espacios claros
              con control real por perfil.
            </p>
          </div>
          <div className="landing-feature-grid">
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Keyboard size={20} />
              </span>
              <h3>Pantalla Kiosco con bloqueo PIN</h3>
              <p>
                Tus socios escriben su @usuario, código corto o escanean su QR. Reciben saludos
                personalizados, aviso si su membresía vence en 5 días y bloqueo por PIN.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <FileSpreadsheet size={20} />
              </span>
              <h3>Importa tu lista de Excel</h3>
              <p>
                Sube tu archivo .xlsx o .csv y Gymia configura socios, vencimientos y códigos
                cortos automáticamente en minutos.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <BarChart3 size={20} />
              </span>
              <h3>Gráficas claras de dinero</h3>
              <p>
                Ve entradas por ventas, salidas por retiros o devoluciones y balance neto de los
                últimos 7 días de un vistazo.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Wallet size={20} />
              </span>
              <h3>Caja individual por empleado</h3>
              <p>
                No se permite cobrar sin abrir turno. Cada recepcionista o dueño abre y cierra su
                propia caja bajo su sesión.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <ShieldCheck size={20} />
              </span>
              <h3>Permisos separados por rol</h3>
              <p>
                Dueño administra todo; Recepción vende, cobra y registra accesos sin tocar ajustes;
                Entrenador gestiona sus aprendices y sesiones.
              </p>
            </article>
            <article className="landing-feature-card">
              <span className="ios-tile-orb">
                <Lock size={20} />
              </span>
              <h3>Listo para NFC y huella</h3>
              <p>
                Opera hoy con teclado y QR, preparado para conectar lectores NFC o biométricos
                conforme crezca tu gimnasio.
              </p>
            </article>
          </div>
        </section>

        {/* Roadmap: iOS, Android & Windows .exe */}
        <section className="landing-roadmap">
          <div className="landing-roadmap-copy">
            <span className="eyebrow">ECOSISTEMA EN EXPANSIÓN</span>
            <h2>Hoy en cualquier navegador · Próximamente en apps nativas</h2>
            <p>
              Todo funciona con la misma cuenta y base de datos en tiempo real, preparado para
              nuestras próximas aplicaciones oficiales.
            </p>
          </div>
          <div className="landing-platforms">
            <div className="landing-platform-pill">
              <Smartphone size={18} />
              <div>
                <strong>iOS y Android</strong>
                <small>App Atletas y App Dueños</small>
              </div>
            </div>
            <div className="landing-platform-pill">
              <Monitor size={18} />
              <div>
                <strong>Windows (.exe)</strong>
                <small>Recepción y Kiosco de mostrador</small>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="planes" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">PLANES TRANSPARENTES</span>
            <h2>Empieza gratis y escala cuando lo necesites</h2>
            <p>Sin contratos forzosos. Cancela la renovación en cualquier momento.</p>
          </div>

          <div className="landing-plans-split">
            <article className="landing-glass-card">
              <span className="eyebrow">PARA USUARIOS / ATLETAS</span>
              <h3>Gratis · o Gymia Plus ($99 MXN/mes)</h3>
              <ul className="landing-check-list">
                <li>
                  <Check size={16} /> Gratis: hasta 4 rutinas, macros, agua, Coach GymIA, QR y
                  visitas.
                </li>
                <li>
                  <Check size={16} /> Gymia Plus ($99 MXN/mes): rutinas ilimitadas e historial
                  ampliado (90 días de comidas y 300 sesiones).
                </li>
                <li>
                  <Check size={16} /> Funciona aunque tu gimnasio aún no esté registrado.
                </li>
              </ul>
              <Link href="/register" className="button primary">
                Crear mi cuenta gratis <ArrowRight size={16} />
              </Link>
            </article>

            <article className="landing-glass-card">
              <span className="eyebrow">PARA GIMNASIOS</span>
              <h3>Planes por sucursal y crecimiento</h3>
              <div className="landing-gym-tiers">
                {gymPlans.map(([key, plan]) => (
                  <div key={key} className="landing-tier-row">
                    <div>
                      <strong>{plan.name}</strong>
                      <small>
                        {plan.maxBranches} {plan.maxBranches === 1 ? 'sucursal' : 'sucursales'}
                        {key === 'FREE' ? ' · hasta 30 clientes' : ' · clientes ilimitados'}
                      </small>
                    </div>
                    <strong>
                      {plan.priceCents ? `$${(plan.priceCents / 100).toFixed(0)} MXN/mes` : 'Gratis'}
                    </strong>
                  </div>
                ))}
              </div>
              <Link href="/gimnasio/registro" className="button primary">
                Registrar mi gimnasio <ArrowRight size={16} />
              </Link>
            </article>
          </div>
        </section>

        {/* Contact */}
        <section id="contacto" className="landing-contact">
          <div>
            <span className="eyebrow">CONTACTO Y DEMOS</span>
            <h2>¿Tienes un gimnasio o quieres una demostración?</h2>
            <p>
              Escríbenos para ayudarte a migrar tu lista de Excel, configurar tu Kiosco o cotizar un
              plan para más de 10 sucursales.
            </p>
          </div>
          <div className="landing-contact-actions">
            <a
              className="button primary"
              href={`mailto:bytecservissoluciones@gmail.com?subject=${encodeURIComponent('Quiero conocer Gymia para mi gimnasio')}`}
            >
              <Mail size={17} /> Contactar por correo
            </a>
            <a
              className="button secondary"
              href={`mailto:bytecservissoluciones@gmail.com?subject=${encodeURIComponent('Cotización Gymia para varias sucursales')}`}
            >
              Solicitar cotización
            </a>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div>
          <strong>gymia.</strong> · Plataforma de entrenamiento y gestión de gimnasios.
        </div>
        <div className="landing-footer-links">
          <a href="/legal/v1.2/terminos-condiciones.html" target="_blank" rel="noreferrer">
            Términos
          </a>
          <a href="/legal/v1.2/aviso-privacidad.html" target="_blank" rel="noreferrer">
            Privacidad
          </a>
          <Link href="/login">Acceso Usuarios</Link>
          <Link href="/gimnasio/login">Acceso Gimnasios</Link>
        </div>
      </footer>
    </div>
  );
}

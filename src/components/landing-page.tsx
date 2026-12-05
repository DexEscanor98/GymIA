import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Dumbbell,
  FileSpreadsheet,
  HeartPulse,
  Keyboard,
  Leaf,
  Mail,
  MessageCircle,
  Monitor,
  QrCode,
  Smartphone,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react';
import { LandingPricing } from './landing-pricing';
import { ScrollProgressBar, ScrollReveal } from './scroll-reveal';

const athleteFeatures = [
  {
    num: '01',
    icon: Dumbbell,
    title: 'Rutinas y Modo Entreno',
    desc: 'Diseña series, repeticiones, peso y descanso con plantillas listas y cronómetro integrado en pantalla.',
  },
  {
    num: '02',
    icon: Leaf,
    title: 'Nutrición automática y escáner',
    desc: 'Busca alimentos o escanea el código de barras para calcular calorías, macros e hidratación al instante.',
  },
  {
    num: '03',
    icon: Sparkles,
    title: 'Coach GymIA integrado',
    desc: 'Genera tu rutina dentro de Entrenar y tu plan alimenticio en Nutrición, guardándolos directo en tu perfil.',
  },
  {
    num: '04',
    icon: QrCode,
    title: 'Tu @usuario único, QR y foto',
    desc: 'Identifícate en segundos al llegar al gimnasio con tu @usuario irrepetible, código corto y credencial QR.',
  },
  {
    num: '05',
    icon: HeartPulse,
    title: 'Ficha médica y de emergencia',
    desc: 'Alergias, tipo de sangre, condiciones físicas y contacto de emergencia siempre actualizados y privados.',
  },
  {
    num: '06',
    icon: Activity,
    title: 'Visitas reales y clases grupales',
    desc: 'Consulta tus asistencias diarias y reserva lugar en clases fijas de spinning, funcional o yoga en 1 toque.',
  },
];

const gymFeatures = [
  {
    num: '01',
    icon: Keyboard,
    title: 'Pantalla Kiosco con bloqueo PIN',
    desc: 'Bienvenida a pantalla completa con foto, frase motivadora, alerta 5 días antes de vencer y bloqueo seguro por PIN.',
  },
  {
    num: '02',
    icon: FileSpreadsheet,
    title: 'Importa tu lista desde Excel',
    desc: 'Sube tu archivo .xlsx o .csv y Gymia configura socios, vencimientos y códigos cortos automáticamente.',
  },
  {
    num: '03',
    icon: BarChart3,
    title: 'Flujo de dinero en tiempo real',
    desc: 'Visualiza ingresos, retiros, devoluciones y balance neto de los últimos 7 días con gráficas limpias y directas.',
  },
  {
    num: '04',
    icon: Wallet,
    title: 'Caja POS, tickets y adeudos',
    desc: 'Carrito de varios productos, pagos parciales y abonos, tickets térmicos (58mm/80mm) y cortes en Excel o PDF.',
  },
  {
    num: '05',
    icon: MessageCircle,
    title: 'Avisos WhatsApp y clases fijas',
    desc: 'Envía recordatorios por vencer o adeudo gratis en 1 clic por WhatsApp y gestiona clases grupales por paquete.',
  },
  {
    num: '06',
    icon: CalendarDays,
    title: 'Roles separados y listo para hardware',
    desc: 'Dueño, Recepción y Entrenador con turnos propios. Opera hoy con teclado y QR; preparado para NFC, huella y .exe.',
  },
];

export function LandingPage() {
  return (
    <div className="landing-page">
      <ScrollProgressBar />

      {/* Subtle Architectural Ambient Light */}
      <div className="landing-ambient" aria-hidden="true">
        <span className="ambient-orb orb-1" />
        <span className="ambient-orb orb-2" />
      </div>

      {/* Floating Editorial Glass Navbar */}
      <header className="landing-nav-wrap">
        <div className="landing-nav">
          <Link href="/" className="brand landing-brand">
            <span className="brand-symbol">
              <Activity size={20} />
            </span>
            <span className="brand-wordmark">
              gymia<span className="brand-dot">.</span>
            </span>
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
        {/* Editorial Hero */}
        <section className="landing-hero">
          <div className="landing-hero-anim-1">
            <span className="landing-pill-kicker">
              <span className="kicker-dot" /> ECOSISTEMA GYMIA · DOS PORTALES INDEPENDIENTES
            </span>
          </div>

          <h1 className="landing-hero-anim-2">
            Entrena a tu ritmo.
            <br />
            <em>Administra tu gimnasio sin esfuerzo.</em>
          </h1>

          <p className="landing-hero-sub landing-hero-anim-3">
            Software diseñado con precisión editorial y fluidez táctil: una app gratuita para cada
            persona que entrena y una plataforma completa con Kiosco PIN, Excel, clases y caja por
            turno para dueños de gimnasio.
          </p>

          <div className="landing-hero-ctas landing-hero-anim-4">
            <Link href="/register" className="button primary">
              <UserRound size={17} /> Empezar gratis como Usuario <ArrowRight size={17} />
            </Link>
            <Link href="/gimnasio/registro" className="button secondary">
              <Building2 size={17} /> Registrar mi Gimnasio
            </Link>
          </div>

          <div className="landing-trust-ribbon landing-hero-anim-5" aria-label="Ventajas clave">
            <div>
              <strong>0%</strong>
              <span>Comisión por socio</span>
            </div>
            <span className="ribbon-sep" aria-hidden="true" />
            <div>
              <strong>2 Portales</strong>
              <span>Usuario y Dueño separados</span>
            </div>
            <span className="ribbon-sep" aria-hidden="true" />
            <div>
              <strong>3 min</strong>
              <span>Para importar tu Excel</span>
            </div>
            <span className="ribbon-sep" aria-hidden="true" />
            <div>
              <strong>1 mes gratis</strong>
              <span>En suscripción anual</span>
            </div>
          </div>

          <div className="landing-dual-preview">
            <ScrollReveal variant="left" delay={60}>
              <article className="landing-glass-card accent-user">
                <div className="landing-card-badge">
                  <UserRound size={15} /> Portal exclusivo · Usuarios y Atletas
                </div>
                <h2>
                  Tu espacio personal de <em>entrenamiento</em>
                </h2>
                <p>
                  Lleva rutinas con cronómetro, macros con escáner de código de barras, hidratación,
                  Coach GymIA, ficha médica y tu @usuario único con credencial QR.
                </p>
                <div className="inline-actions">
                  <Link href="/login" className="button primary small">
                    Entrar como Usuario <ArrowRight size={15} />
                  </Link>
                  <Link href="/register" className="button secondary small">
                    Crear cuenta gratis
                  </Link>
                </div>
              </article>
            </ScrollReveal>

            <ScrollReveal variant="right" delay={140}>
              <article className="landing-glass-card accent-gym">
                <div className="landing-card-badge dark-badge">
                  <Building2 size={15} /> Portal exclusivo · Dueños y Recepción
                </div>
                <h2>
                  Control total de tu <em>negocio</em>
                </h2>
                <p>
                  Importa socios desde Excel, activa tu Kiosco con bienvenida a pantalla completa y
                  PIN, cobra con carrito POS, lleva adeudos y separa la caja de cada turno.
                </p>
                <div className="inline-actions">
                  <Link href="/gimnasio/login" className="button light-solid small">
                    Entrar como Gimnasio <ArrowRight size={15} />
                  </Link>
                  <Link href="/gimnasio/registro" className="button dark-ghost small">
                    Registrar mi gym
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          </div>
        </section>

        {/* Section 1: Users / Athletes */}
        <section id="atletas" className="landing-section">
          <ScrollReveal variant="up">
            <div className="landing-section-head">
              <span className="eyebrow">PARA QUIEN ENTRENA</span>
              <h2>
                Todo lo que necesitas, <em>con o sin gimnasio registrado</em>
              </h2>
              <p>
                Comienza hoy gratis desde cualquier celular. Si tu gimnasio usa Gymia, tu cuenta se
                vincula al instante con tu @usuario o código QR.
              </p>
            </div>
          </ScrollReveal>

          <div className="landing-feature-grid">
            {athleteFeatures.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.num} variant="up" delay={idx * 70}>
                  <article className="landing-feature-card">
                    <div className="landing-feature-top">
                      <span className="ios-tile-orb">
                        <Icon size={19} />
                      </span>
                      <span className="feature-index">{item.num}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Section 2: Gym Owners */}
        <section id="gimnasios" className="landing-section">
          <ScrollReveal variant="up">
            <div className="landing-section-head">
              <span className="eyebrow">PARA DUEÑOS Y RECEPCIÓN</span>
              <h2>
                Intuitivo para cualquier edad, <em>poderoso para operar</em>
              </h2>
              <p>
                Sin menús laberínticos ni pantallas encerradas. Cinco espacios abiertos y claros con
                control real por turno y por perfil.
              </p>
            </div>
          </ScrollReveal>

          <div className="landing-feature-grid">
            {gymFeatures.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.num} variant="up" delay={idx * 70}>
                  <article className="landing-feature-card">
                    <div className="landing-feature-top">
                      <span className="ios-tile-orb">
                        <Icon size={19} />
                      </span>
                      <span className="feature-index">{item.num}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Roadmap: iOS, Android & Windows .exe */}
        <ScrollReveal variant="scale">
          <section className="landing-roadmap">
            <div className="landing-roadmap-copy">
              <span className="eyebrow">ECOSISTEMA EN EXPANSIÓN</span>
              <h2>
                Hoy en cualquier navegador · <em>Próximamente apps nativas</em>
              </h2>
              <p>
                Todo funciona con la misma cuenta y base de datos en tiempo real, preparado para
                nuestras aplicaciones oficiales de bolsillo y escritorio.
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
        </ScrollReveal>

        {/* Pricing (Interactive Monthly / Annual toggle) */}
        <ScrollReveal variant="up">
          <LandingPricing />
        </ScrollReveal>

        {/* Contact */}
        <ScrollReveal variant="scale">
          <section id="contacto" className="landing-contact">
            <div>
              <span className="eyebrow">CONTACTO Y DEMOSTRACIONES</span>
              <h2>
                ¿Tienes un gimnasio o quieres una <em>demostración personal</em>?
              </h2>
              <p>
                Escríbenos para ayudarte a migrar tu lista de Excel, configurar tu pantalla Kiosco o
                cotizar un plan a la medida para más de 10 sucursales.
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
        </ScrollReveal>
      </main>

      <footer className="landing-footer">
        <div>
          <strong className="brand-wordmark">gymia.</strong> · Plataforma de entrenamiento y gestión
          de gimnasios.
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

import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const plusJakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-sans',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

const cormorant = localFont({
  src: [
    {
      path: './fonts/cormorant-garamond-latin.woff2',
      weight: '500 700',
      style: 'normal',
    },
    {
      path: './fonts/cormorant-garamond-italic-latin.woff2',
      weight: '500 700',
      style: 'italic',
    },
  ],
  variable: '--font-serif',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-mono',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Gymia · Plataforma de entrenamiento y gestión de gimnasios',
  description:
    'Entrena a tu ritmo y administra tu gimnasio con elegancia: rutinas, nutrición, Kiosco PIN, Excel, clases grupales y caja por turno.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Gymia' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f6f5f2' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${plusJakarta.variable} ${cormorant.variable} ${jetbrainsMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}

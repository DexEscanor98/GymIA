import type { Metadata, Viewport } from 'next';
import './globals.css';
import { InstallAppButton } from '@/components/install-app-button';
export const metadata: Metadata = {
  title: 'Gymia · Tu app de entrenamiento, rutinas y nutrición',
  description:
    'Registra tus rutinas, entrenamientos, macros y visitas al gimnasio, esté o no registrado tu gym.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Gymia' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#eef2f7' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        {children}
        <InstallAppButton />
      </body>
    </html>
  );
}

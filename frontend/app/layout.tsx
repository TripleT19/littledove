import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: {
    default: 'Little Dove — Multi-Service Management',
    template: '%s · Little Dove',
  },
  description:
    'Manage cafés, restaurant, bakery, hostels, and car hire in one place.',
  applicationName: 'Little Dove',
  icons: {
    icon:     [{ url: '/logo.png', type: 'image/png' }],
    shortcut: '/logo.png',
    apple:    '/logo.png',
  },
  manifest: '/site.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#0ea5e9',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
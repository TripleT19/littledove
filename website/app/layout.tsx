import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { SiteSettingsProvider } from '@/lib/site-settings';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { WhatsAppButton } from '@/components/layout/WhatsAppButton';
import { ScrollToTop } from '@/components/layout/ScrollToTop';
import { SITE } from '@/lib/config';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),

  /* ── BROWSER TAB ICON ──────────────────────────────────── */
  icons: {
    icon: [
      { url: '/favicon.ico',    sizes: 'any' },
      { url: '/icon.png',       type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple:    '/apple-icon.png',
  },

  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={inter.variable}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-screen flex flex-col">
        <SiteSettingsProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <WhatsAppButton />
          <ScrollToTop />
        </SiteSettingsProvider>
      </body>
    </html>
  );
}
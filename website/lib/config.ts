/* ══════════════════════════════════════════════════════════════
   SITE — static defaults
   ──────────────────────────────────────────────────────────────
   These are the fallbacks used when the backend hasn't loaded
   yet (or if it fails). Runtime values from SiteSettings take
   precedence — see `applyRuntimeSettings` below.
   ══════════════════════════════════════════════════════════════ */

export const SITE = {
  name: 'Little Dove Investments',
  tagline: 'Restaurants · Cafés · Student Hostels',
  description:
    'Serving the University of Livingstonia community with quality dining and safe, modern student accommodation.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://littledoveinvestments.com',
  phone: process.env.NEXT_PUBLIC_PHONE ?? '+265 991 234 567',
  email: process.env.NEXT_PUBLIC_EMAIL ?? 'info@littledoveinvestments.com',
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP ?? '265991234567',
};

export const CAMPUSES = [
  {
    id: 'laws',
    name: 'UNILIA Laws Campus',
    short: 'Laws Campus',
    location: 'Rumphi, Malawi',
    tagline: 'Restaurant & Hostels',
  },
  {
    id: 'kaningina',
    name: "UNILIA Kaning'ina Campus",
    short: "Kaning'ina",
    location: 'Mzuzu, Malawi',
    tagline: 'Café & Restaurant',
  },
] as const;

/* ══════════════════════════════════════════════════════════════
   RUNTIME OVERRIDES
   ──────────────────────────────────────────────────────────────
   Populated once by `SiteSettingsProvider` after fetching
   `/api/public/settings`. Every `WHATSAPP_LINK()` call, every
   `runtimePhone()` call, etc., then uses the admin-configured
   values without any component-level changes.
   ══════════════════════════════════════════════════════════════ */

let _phone:    string | null = null;
let _email:    string | null = null;
let _whatsapp: string | null = null;
let _name:     string | null = null;
let _tagline:  string | null = null;
let _url:      string | null = null;

export function applyRuntimeSettings(
  s: Record<string, string | undefined | null>,
): void {
  if (s.contact_phone)   _phone    = s.contact_phone;
  if (s.contact_email)   _email    = s.contact_email;
  if (s.whatsapp_number) _whatsapp = s.whatsapp_number;
  if (s.company_name)    _name     = s.company_name;
  if (s.company_tagline) _tagline  = s.company_tagline;
  if (s.site_url)        _url      = s.site_url;
}

export function runtimePhone():    string { return _phone    ?? SITE.phone;    }
export function runtimeEmail():    string { return _email    ?? SITE.email;    }
export function runtimeWhatsApp(): string { return _whatsapp ?? SITE.whatsapp; }
export function runtimeName():     string { return _name     ?? SITE.name;     }
export function runtimeTagline():  string { return _tagline  ?? SITE.tagline;  }
export function runtimeUrl():      string { return _url      ?? SITE.url;      }

/* ══════════════════════════════════════════════════════════════
   WHATSAPP LINK
   ──────────────────────────────────────────────────────────────
   Was `const`, now a `function` so it reads the runtime number
   each time it's called. Every existing call site
   (`WHATSAPP_LINK()`, `WHATSAPP_LINK('Hi')`) works unchanged.
   ══════════════════════════════════════════════════════════════ */

export function WHATSAPP_LINK(
  msg = 'Hello Little Dove, I would like to enquire',
): string {
  const raw = runtimeWhatsApp();
  const num = raw.replace(/\D/g, '');
  if (!num) return '#';
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}
// lib/config.ts

export const SITE = {
  name: 'Little Dove Investments',
  shortName: 'Little Dove',
  suffix: 'Investments',
  phone: '+265 991 234 567',
  email: 'hello@littledove.com',
  whatsapp: '+265991234567',
};

export const CAMPUSES = [
  { id: 'laws', name: 'Laws Campus',      location: 'Area 43, Lilongwe',   tagline: 'Main campus' },
  { id: 'kani', name: "Kaning'ina Campus", location: "Kaning'ina, Lilongwe", tagline: 'Satellite' },
];

/* ── Runtime overrides (populated from backend SiteSettings) ── */
let _whatsapp: string | null = null;
let _phone:    string | null = null;
let _email:    string | null = null;
let _name:     string | null = null;

/**
 * Called once when site settings load. This makes every existing
 * `WHATSAPP_LINK()` call instantly use the admin-configured number.
 */
export function applyRuntimeSettings(s: Record<string, string>): void {
  if (s.whatsapp_number) _whatsapp = s.whatsapp_number;
  if (s.contact_phone)   _phone    = s.contact_phone;
  if (s.contact_email)   _email    = s.contact_email;
  if (s.company_name)    _name     = s.company_name;
}

export function runtimePhone(): string { return _phone    ?? SITE.phone; }
export function runtimeEmail(): string { return _email    ?? SITE.email; }
export function runtimeName():  string { return _name     ?? SITE.name; }

/**
 * WhatsApp deep link. Reads from the runtime value first, falls back
 * to `SITE.whatsapp` when settings haven't loaded yet.
 */
export function WHATSAPP_LINK(message?: string): string {
  const raw = _whatsapp ?? SITE.whatsapp;
  const num = (raw || '').replace(/\D/g, '');
  if (!num) return '#';
  return message
    ? `https://wa.me/${num}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${num}`;
}
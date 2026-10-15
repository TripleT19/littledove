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

export const WHATSAPP_LINK = (msg = 'Hello Little Dove, I would like to enquire') =>
  `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(msg)}`;
/* ══════════════════════════════════════════════════════════════
   HOSTELS
   ══════════════════════════════════════════════════════════════ */

export interface HostelImage {
  id: number;
  url: string;
  caption?: string | null;
  is_cover: boolean;
}

export interface HostelRoom {
  id: number;
  room_number: string;
  room_type: string;
  capacity: number;
  active_occupants: number;
  available_beds: number;
  price_per_month: number;
}

export interface HostelSummary {
  id: number;
  slug: string;
  name: string;
  gender: 'male' | 'female' | 'mixed';
  tagline?: string | null;
  description?: string | null;
  hero_image?: string | null;
  amenities?: string[];
  campus?: string | null;
  location?: string | null;
  is_featured?: boolean;
  total_rooms: number;
  total_beds: number;
  occupied_beds?: number;
  available_beds: number;
  from_price?: number | null;
}

export interface HostelDetail extends HostelSummary {
  long_description?: string | null;
  included_items?: string[];
  house_rules?: string[];
  nearby_places?: string[];
  meta_title?: string | null;
  meta_description?: string | null;
  outlet_name?: string | null;
  images: HostelImage[];
  rooms: HostelRoom[];
}

/* ══════════════════════════════════════════════════════════════
   OUTLETS (Restaurants & Cafés)
   ══════════════════════════════════════════════════════════════ */

export interface OpeningHours {
  day: string;
  open?: string | null;
  close?: string | null;
  closed?: boolean;
}

export interface GalleryImage {
  url: string;
  caption?: string | null;
}

export interface MenuItem {
  id: number;
  name: string;
  description?: string | null;
  price: number;
  image?: string | null;
  is_available: boolean;
  is_featured: boolean;
}

export interface MenuCategory {
  id: number;
  name: string;
  description?: string | null;
  items: MenuItem[];
}

/**
 * Shape returned by GET /api/public/outlets
 */
export interface OutletSummary {
  id: number;
  slug: string;
  name: string;
  type: string;
  campus?: string | null;
  location?: string | null;
  tagline?: string | null;
  description?: string | null;
  hero_image?: string | null;
  opening_hours?: OpeningHours[];
  features?: string[];
  phone?: string | null;
  menu_item_count: number;
  from_price?: number | null;
}

/**
 * Shape returned by GET /api/public/outlets/{slug}
 * Extends the summary with everything the detail page needs.
 */
export interface OutletDetail extends OutletSummary {
  long_description?: string | null;
  gallery: GalleryImage[];
  email?: string | null;
  map_embed_url?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  menu: MenuCategory[];
  today_hours?: OpeningHours | null;
  is_open_now: boolean;
}

/* ══════════════════════════════════════════════════════════════
   TESTIMONIALS
   ══════════════════════════════════════════════════════════════ */

export interface Testimonial {
  id: number;
  name: string;
  role?: string | null;
  quote: string;
  avatar_url?: string | null;
}

/* ══════════════════════════════════════════════════════════════
   BOOKINGS
   ══════════════════════════════════════════════════════════════ */

export interface SemesterInfo {
  name: string;
  start: string;
  end: string;
}

export interface BookingResponse {
  message: string;
  reference: string;
  booking_code: string;
  reserved_until: string;
  hours_left: number;
  semester: SemesterInfo;
  email_sent: boolean;
}

export interface BookingStatus {
  booking_code: string;
  reference: string;
  status: 'pending' | 'paid' | 'expired' | 'cancelled';
  is_active: boolean;
  is_expired: boolean;
  full_name: string;
  email: string;
  hostel: { id: number; name: string; slug: string } | null;
  room: { id: number; room_number: string; room_type: string } | null;
  check_in: string | null;
  semester_name: string | null;
  semester_start: string | null;
  semester_end: string | null;
  reserved_until: string | null;
  hours_left: number | null;
  payment_confirmed_at: string | null;
  created_at: string | null;
}
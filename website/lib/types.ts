/* ============================================================
   HOSTELS
   ============================================================ */

export interface HostelImage {
  id: number;
  url: string;
  caption?: string | null;
  is_cover: boolean;
}

export interface HostelOccupant {
  name: string;
  initials: string;
}

export interface HostelRoom {
  id: number;
  room_number: string;
  room_type: string;
  capacity: number;
  active_occupants: number;
  available_beds: number;
  price_per_month: number;
  occupancy?: boolean[];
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
  total_occupants?: number;
  top_occupants?: HostelOccupant[];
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
  payment_options?: {
    min_months: number;
    max_months: number;
  };
}

/* ============================================================
   OUTLETS
   ============================================================ */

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

export interface DeliveryLocation {
  id: number;
  name: string;
  fee: number;
}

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
  delivery_enabled?: boolean;
  takeaway_box_fee?: number;
  allow_own_container?: boolean;
}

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
  delivery_locations?: DeliveryLocation[];
}

/* ============================================================
   TESTIMONIALS
   ============================================================ */

export interface Testimonial {
  id: number;
  name: string;
  role?: string | null;
  quote: string;
  avatar_url?: string | null;
}

/* ============================================================
   HOSTEL BOOKINGS
   ============================================================ */

export type HostelBookingPaymentMethod = 'online' | 'manual';

export type BookingStatusValue =
  | 'pending'
  | 'awaiting_confirmation'
  | 'paid'
  | 'expired'
  | 'cancelled';

/**
 * `inquiries.payment_status` lifecycle. Distinct from `status` —
 * a booking can be `status: 'cancelled'` with `payment_status: 'failed'`.
 */
export type BookingPaymentStatusValue =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired';

export interface HostelBookingPayload {
  full_name: string;
  email: string;
  phone: string;
  hostel_slug: string;
  room_id: number;
  check_in?: string;
  payment_amount: number;
  payment_method: HostelBookingPaymentMethod;
  message?: string;
  _hp?: string;
}

export interface SemesterInfo {
  name: string;
  start: string;
  end: string;
}

export interface PaymentCoverage {
  rate: number;
  amount: number;
  full_months: number;
  partial_amount: number;
  partial_balance: number;
  months_touched: number;
  has_partial: boolean;
  semester_months: number;
  semester_amount: number;
  semester_balance: number;
  is_semester_paid: boolean;
}

export interface BookingResponse {
  id: number;
  access_token: string;
  booking_code: string;
  reference: string;
  message: string;
  reserved_until: string;
  hours_left: number;
  semester: SemesterInfo;
  semester_months?: number;
  payment_amount?: number;
  payment_months?: number;
  payment_currency?: string;
  payment_rate?: number;
  email_sent: boolean;
  checkout_available: boolean;
  payment_method?: HostelBookingPaymentMethod;
  expiry_days?: number;
  whatsapp_number?: string;
}

/**
 * A manual-payment top-up request submitted after the booking is
 * already paid. Stored in `inquiries.payment_payload.top_up_requests`.
 */
export interface TopUpRequest {
  id: string;
  amount: number;
  note: string | null;
  status: 'pending' | 'confirmed' | 'rejected';
  created_at: string | null;
  receipt_uploaded: boolean;
}

export interface BookingStatus {
  id: number;
  access_token: string;
  booking_code: string;
  receipt_number?: string | null;
  reference: string;
  status: BookingStatusValue;
  is_active: boolean;
  is_expired: boolean;
  full_name: string;
  email: string;
  hostel: {
    id: number;
    name: string;
    slug: string;
    gender?: 'male' | 'female' | 'mixed'; 
  } | null;
  room_id: number | null;
  room: {
    id: number;
    room_number: string;
    room_type: string;
  } | null;
  check_in: string | null;
  semester_name: string | null;
  semester_start: string | null;
  semester_end: string | null;
  reserved_until: string | null;
  hours_left: number | null;
  payment_amount?: number | null;
  payment_months?: number | null;
  payment_rate?: number | null;
  payment_coverage?: PaymentCoverage | null;
  payment_currency?: string | null;
  payment_reference?: string | null;
  payment_confirmed_at: string | null;
  created_at: string | null;
  payment_method?: HostelBookingPaymentMethod;
  expires_at?: string | null;
  payment_proof?: string | null;

  /* ── Manual payment flow ──────────────────────────────────── */
  /** Lifecycle of the payment itself. */
  payment_status: BookingPaymentStatusValue;
  /** `true` once the applicant has uploaded a receipt. */
  payment_proof_uploaded: boolean;
  /** Free-text note attached at upload time. */
  payment_proof_note?: string | null;
  /** Manual top-ups submitted after the booking is paid. */
  top_up_requests: TopUpRequest[];

  /* ── Checkout state (occupancy closed) ───────────────────── */
  checked_out?: boolean;
  checkout_date?: string | null;

  /* ── Current global setting (drives online vs manual UI) ─── */
  online_payments_enabled?: boolean;
}

export interface BookingPublicSettings {
  online_payments_enabled: string | boolean | number;
  min_payment_months: string | number;
  min_payment_absolute: string | number;
  max_payment_months: string | number;
  payment_proof_whatsapp: string;
  booking_expiry_days: string | number;
}

/* ============================================================
   RECEIPTS
   ============================================================ */

export interface ReceiptPayment {
  tx_ref: string | null;
  amount: number;
  at: string | null;
}

export interface ReceiptData {
  receipt_number: string | null;
  reference: string;
  booking_code: string;
  paid_at: string;
  amount: number;
  currency: string;
  rate: number | null;
  coverage: PaymentCoverage | null;
  gateway: string;
  method: string;
  operator?: string | null;
  transaction_id?: string | null;
  payments: ReceiptPayment[];
  customer: {
    name: string;
    email: string | null;
    phone?: string | null;
  };
  hostel: {
    name: string;
    campus?: string | null;
  } | null;
  room: {
    number: string;
    type: string;
  } | null;
  start_month: string | null;
  site: {
    name: string;
    email: string;
    phone: string;
    whatsapp: string;
  };
}

/* ============================================================
   RESTAURANT ORDERING
   ============================================================ */

export interface OrderLine {
  id?: number;
  menu_item_id?: number;
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  notes?: string | null;
}

export type OrderStatusValue =
  | 'pending'
  | 'paid'
  | 'taken'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export type OrderType =
  | 'takeaway'
  | 'dine_in'
  | 'delivery';

export type FulfillmentType =
  | 'takeaway_box'
  | 'own_container';

export interface OrderStatus {
  id: number;
  order_no: string;
  access_token: string;
  status: OrderStatusValue;
  payment_status: 'unpaid' | 'paid' | 'failed' | 'refunded';
  is_expired: boolean;
  order_type: OrderType;
  pickup_time?: string | null;
  fulfillment_type?: FulfillmentType | null;
  delivery_location_id?: number | null;
  delivery_location_name?: string | null;
  delivery_fee: number;
  takeaway_box_fee: number;
  notes?: string | null;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  outlet: {
    id: number;
    name: string;
    slug: string;
    type?: string;
    campus?: string;
    phone?: string;
  } | null;
  items: OrderLine[];
  subtotal: number;
  total: number;
  currency: string;
  payment_amount?: number | null;
  payment_reference?: string | null;
  payment_due_at?: string | null;
  payment_confirmed_at?: string | null;
  taken_at?: string | null;
  preparing_at?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  created_at: string | null;
}

export interface CartLine {
  menuItemId: number;
  name: string;
  price: number;
  image?: string | null;
  quantity: number;
  notes?: string | null;
}

/* ============================================================
   MEAL PLAN SUBSCRIPTIONS
   ============================================================ */

export type MealType =
  | 'breakfast'
  | 'half_meal'
  | 'full_meal';

export interface MealPlanOption {
  meal_type: MealType;
  label: string;
  description: string | null;
  monthly_rate: number;
  meals_per_day: number;
}

export interface MealPlanCafe {
  id: number;
  slug: string;
  name: string;
  campus?: string | null;
  location?: string | null;
  tagline?: string | null;
  hero_image?: string | null;
  phone?: string | null;
  plans: MealPlanOption[];
}

export interface MealPlanPayment {
  id: number;
  amount: number;
  payment_date: string | null;
  method: string | null;
  reference: string | null;
  type: string;
}

export interface MealPlanSubscription {
  id: number;
  access_token: string;
  reference: string;
  receipt_number: string | null;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  payment_status: 'pending' | 'paid' | 'failed';
  subscriber_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  meal_type: MealType;
  months: number;
  monthly_rate: number;
  total_amount: number;
  amount_paid: number;
  start_date: string | null;
  end_date: string | null;
  days_remaining: number | null;
  total_days: number | null;
  days_passed: number | null;
  payment_method: string | null;
  payment_reference: string | null;
  payment_due_at: string | null;
  payment_confirmed_at: string | null;
  notes: string | null;
  outlet: {
    id: number;
    name: string;
    slug: string;
    campus?: string | null;
    phone?: string | null;
  } | null;
  payments: MealPlanPayment[];
  created_at: string | null;
}

/* ============================================================
   CAREERS
   ============================================================ */

export type JobType =
  | 'full_time'
  | 'part_time'
  | 'contract'
  | 'internship'
  | 'casual';

export interface Career {
  id: number;
  title: string;
  slug: string;
  department: string | null;
  location: string | null;
  job_type: JobType;
  job_type_label: string;
  description: string | null;
  long_description: string | null;
  responsibilities: string[];
  requirements: string[];
  benefits: string[];
  salary_range: string | null;
  closing_date: string | null;
  days_remaining: number | null;
  positions_available: number;
  is_featured: boolean;
  is_open: boolean;
  created_at: string | null;
}

/* ============================================================
   CAREER APPLICATIONS
   ============================================================ */

export interface CareerApplicationResult {
  message: string;
  reference: string;
  id: number;
}
import axios, { AxiosError } from 'axios';
import type { CareerApplicationResult } from './types';
import type { Career } from './types';
import type {
  OrderStatus,
  BookingResponse,
  BookingStatus,
  HostelDetail,
  HostelSummary,
  MealPlanCafe,
  MealPlanSubscription,
  MealType,
  OutletDetail,
  OutletSummary,
  ReceiptData,
  Testimonial,
} from './types';

/* ══════════════════════════════════════════════════════════════
   BASE URL
   ─────────────────────────────────────────────────────────────
   The base already includes /api/public, so every function below
   passes a path WITHOUT the /public prefix.
   ══════════════════════════════════════════════════════════════ */

const BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/public';

export const api = axios.create({
  baseURL: BASE,
  headers: { Accept: 'application/json' },
  timeout: 25000,
});

/* ══════════════════════════════════════════════════════════════
   RETRY HELPER
   Retries once on network / 5xx errors. Never retries on 4xx.
   ONLY use with GET endpoints and idempotent POST lookups —
   NEVER on writes that create state.
   ══════════════════════════════════════════════════════════════ */

async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 2,
  delayMs = 400,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (err instanceof AxiosError && err.response && err.response.status < 500) {
        throw err;
      }
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

/* ══════════════════════════════════════════════════════════════
   HOSTELS
   ══════════════════════════════════════════════════════════════ */

export async function getHostels(): Promise<HostelSummary[]> {
  try {
    const hostels = await withRetry(() =>
      api.get<HostelSummary[]>('/hostels').then((r) => r.data),
    );
    return Array.isArray(hostels) ? hostels : [];
  } catch {
    return [];
  }
}

export async function getHostel(slug: string): Promise<HostelDetail | null> {
  if (!slug || slug === 'null' || slug === 'undefined') return null;
  try {
    const hostel = await withRetry(() =>
      api.get<HostelDetail>(`/hostels/${slug}`).then((r) => r.data),
    );
    return hostel ?? null;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 404) return null;
    throw err;
  }
}

/* ══════════════════════════════════════════════════════════════
   OUTLETS
   ══════════════════════════════════════════════════════════════ */

export async function getOutlets(): Promise<OutletSummary[]> {
  try {
    const outlets = await withRetry(() =>
      api.get<OutletSummary[]>('/outlets').then((r) => r.data),
    );
    return Array.isArray(outlets) ? outlets : [];
  } catch {
    return [];
  }
}

export async function getOutlet(slug: string): Promise<OutletDetail | null> {
  if (!slug || slug === 'null' || slug === 'undefined') return null;
  try {
    const outlet = await withRetry(() =>
      api.get<OutletDetail>(`/outlets/${slug}`).then((r) => r.data),
    );
    return outlet ?? null;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 404) return null;
    throw err;
  }
}

/* ══════════════════════════════════════════════════════════════
   TESTIMONIALS
   ══════════════════════════════════════════════════════════════ */

export async function getTestimonials(): Promise<Testimonial[]> {
  try {
    const items = await withRetry(() =>
      api.get<Testimonial[]>('/testimonials').then((r) => r.data),
    );
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

/* ══════════════════════════════════════════════════════════════
   PUBLIC WRITES (never retried)
   ══════════════════════════════════════════════════════════════ */

export const submitInquiry = (payload: Record<string, any>) =>
  api.post('/inquiries', payload).then((r) => r.data);

export const submitHostelBooking = (
  payload: Record<string, any>,
): Promise<BookingResponse> =>
  api.post('/hostel-bookings', payload).then((r) => r.data);

export const submitMealPlanInquiry = (payload: Record<string, any>) =>
  api.post('/meal-plan-inquiry', payload).then((r) => r.data);

/* ══════════════════════════════════════════════════════════════
   BOOKING LOOKUP
   ══════════════════════════════════════════════════════════════ */

export const lookupBooking = (
  email: string,
  code: string,
): Promise<BookingStatus> =>
  api.post('/hostel-bookings/lookup', { email, code }).then((r) => r.data);

export const getBookingByToken = (token: string): Promise<BookingStatus> =>
  withRetry(() =>
    api
      .get<BookingStatus>(`/hostel-bookings/t/${encodeURIComponent(token)}`)
      .then((r) => r.data),
  );

export const resendBookingEmail = (email: string) =>
  api.post('/hostel-bookings/resend', { email }).then((r) => r.data);

/* ══════════════════════════════════════════════════════════════
   HOSTEL PAYMENT
   ══════════════════════════════════════════════════════════════ */

export const initiateBookingPayment = (
  inquiryId: number,
): Promise<{ checkout_url: string; tx_ref: string }> =>
  api.post(`/bookings/${inquiryId}/pay`).then((r) => r.data);

export const payMoreOnBooking = (
  token: string,
  amount: number,
): Promise<{ checkout_url: string; tx_ref: string }> =>
  api
    .post(`/bookings/${encodeURIComponent(token)}/pay-more`, { amount })
    .then((r) => r.data);

/* ══════════════════════════════════════════════════════════════
   RECEIPT
   ══════════════════════════════════════════════════════════════ */

export async function getReceipt(token: string): Promise<ReceiptData> {
  return withRetry(() =>
    api
      .get<ReceiptData>(`/bookings/${encodeURIComponent(token)}/receipt`)
      .then((r) => r.data),
  );
}

/* ══════════════════════════════════════════════════════════════
   SITE SETTINGS
   ══════════════════════════════════════════════════════════════ */

export async function getPublicSettings(): Promise<Record<string, string>> {
  try {
    const settings = await withRetry(() =>
      api.get<Record<string, string>>('/settings').then((r) => r.data),
    );
    return settings && typeof settings === 'object' ? settings : {};
  } catch {
    return {};
  }
}

/* ══════════════════════════════════════════════════════════════
   RESTAURANT ORDERING
   ─────────────────────────────────────────────────────────────
   pending (unpaid) → paid → taken → preparing → ready → completed
                                  ↘ cancelled
   ══════════════════════════════════════════════════════════════ */

export const placeOrder = (payload: {
  outlet_id: number;
  order_type: 'takeaway' | 'dine_in' | 'delivery';
  pickup_time?: string;
  fulfillment_type?: 'takeaway_box' | 'own_container';
  delivery_location_id?: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  notes?: string;
  items: Array<{ menu_item_id: number; quantity: number; notes?: string }>;
}): Promise<OrderStatus> =>
  api.post('/restaurant-orders', payload).then((r) => r.data);

export const lookupOrder = (
  email: string,
  orderNo: string,
): Promise<OrderStatus> =>
  withRetry(() =>
    api
      .post<OrderStatus>('/restaurant-orders/lookup', {
        email,
        order_no: orderNo,
      })
      .then((r) => r.data),
  );

export const getOrderByToken = (token: string): Promise<OrderStatus> =>
  withRetry(() =>
    api
      .get<OrderStatus>(`/restaurant-orders/t/${encodeURIComponent(token)}`)
      .then((r) => r.data),
  );

export const initiateOrderPayment = (
  orderId: number,
): Promise<{ checkout_url: string; tx_ref: string }> =>
  api.post(`/restaurant-orders/${orderId}/pay`).then((r) => r.data);

export const verifyOrderPayment = (token: string) =>
  withRetry(() =>
    api
      .get(`/restaurant-orders/t/${encodeURIComponent(token)}/verify`)
      .then((r) => r.data),
  );

/* ══════════════════════════════════════════════════════════════
   MEAL PLAN SUBSCRIPTIONS
   ─────────────────────────────────────────────────────────────
   Public self-service: browse cafés → pick a plan → pay → track
   days remaining on /meal-plan-status.
   ══════════════════════════════════════════════════════════════ */

export async function getMealPlanCafes(): Promise<MealPlanCafe[]> {
  try {
    const items = await withRetry(() =>
      api.get<MealPlanCafe[]>('/meal-plans').then((r) => r.data),
    );
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function getMealPlanCafe(
  slug: string,
): Promise<MealPlanCafe | null> {
  if (!slug || slug === 'null' || slug === 'undefined') return null;
  try {
    const cafe = await withRetry(() =>
      api.get<MealPlanCafe>(`/meal-plans/${slug}`).then((r) => r.data),
    );
    return cafe ?? null;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 404) return null;
    throw err;
  }
}

export const createMealPlanSubscription = (payload: {
  outlet_id: number;
  meal_type: MealType;
  months: number;
  start_date: string;
  subscriber_name: string;
  customer_email: string;
  customer_phone: string;
  notes?: string;
}): Promise<MealPlanSubscription> =>
  api.post('/meal-plans/subscribe', payload).then((r) => r.data);

export const getMealPlanSubscription = (
  token: string,
): Promise<MealPlanSubscription> =>
  withRetry(() =>
    api
      .get<MealPlanSubscription>(
        `/meal-plans/t/${encodeURIComponent(token)}`,
      )
      .then((r) => r.data),
  );

export const lookupMealPlanSubscription = (
  email: string,
  code: string,
): Promise<MealPlanSubscription> =>
  withRetry(() =>
    api
      .post<MealPlanSubscription>('/meal-plans/lookup', { email, code })
      .then((r) => r.data),
  );

export const initiateMealPlanPayment = (
  subscriptionId: number,
): Promise<{ checkout_url: string; tx_ref: string }> =>
  api.post(`/meal-plans/${subscriptionId}/pay`).then((r) => r.data);

export const verifyMealPlanPayment = (token: string) =>
  withRetry(() =>
    api
      .get(`/meal-plans/t/${encodeURIComponent(token)}/verify`)
      .then((r) => r.data),
  );

/* ══════════════════════════════════════════════════════════════
   CAREERS
   ══════════════════════════════════════════════════════════════ */

export async function getCareers(): Promise<Career[]> {
  try {
    const items = await withRetry(() =>
      api.get<Career[]>('/careers').then((r) => r.data),
    );
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function getCareer(slug: string): Promise<Career | null> {
  if (!slug || slug === 'null' || slug === 'undefined') return null;
  try {
    return await withRetry(() =>
      api.get<Career>(`/careers/${slug}`).then((r) => r.data),
    );
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 404) return null;
    throw err;
  }
}

/* ══════════════════════════════════════════════════════════════
   CAREER APPLICATIONS
   ══════════════════════════════════════════════════════════════ */

export async function submitCareerApplication(
  careerId: number,
  payload: {
    full_name: string;
    email: string;
    phone: string;
    cover_letter?: string;
    cv?: File | null;
    application_letter?: File | null;
  },
): Promise<CareerApplicationResult> {
  const fd = new FormData();
  fd.append('full_name', payload.full_name);
  fd.append('email', payload.email);
  fd.append('phone', payload.phone);
  if (payload.cover_letter) fd.append('cover_letter', payload.cover_letter);
  if (payload.cv) fd.append('cv', payload.cv);
  if (payload.application_letter) fd.append('application_letter', payload.application_letter);

  const { data } = await api.post<CareerApplicationResult>(
    `/careers/${careerId}/apply`,
    fd,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data;
}
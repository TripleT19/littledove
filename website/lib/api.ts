import axios, { AxiosError } from 'axios';
import type {
  BookingResponse,
  BookingStatus,
  HostelDetail,
  HostelSummary,
  OutletDetail,
  OutletSummary,
  Testimonial,
} from './types';

const BASE =
  process.env.NEXT_PUBLIC_API_URL ??
  'http://localhost:8000/api/public';

export const api = axios.create({
  baseURL: BASE,
  headers: { Accept: 'application/json' },
  timeout: 25000,
});

/* ══════════════════════════════════════════════════════════════
   RETRY HELPER
   Retries once on network / 5xx errors. Never retries on 4xx.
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
   OUTLETS (restaurants & cafés)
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
   PUBLIC WRITES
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
  api.get(`/hostel-bookings/t/${token}`).then((r) => r.data);

export const resendBookingEmail = (email: string) =>
  api.post('/hostel-bookings/resend', { email }).then((r) => r.data);

/* ══════════════════════════════════════════════════════════════
   SITE SETTINGS
   ══════════════════════════════════════════════════════════════ */

export async function getPublicSettings(): Promise<Record<string, string>> {
  try {
    const settings = await api.get<Record<string, string>>('/settings').then((r) => r.data);
    return settings && typeof settings === 'object' ? settings : {};
  } catch {
    return {};
  }
}
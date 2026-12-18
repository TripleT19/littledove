import axios, { AxiosError } from 'axios';

import type {
  CareerApplicationResult,
  Career,
  OrderStatus,
  BookingResponse,
  BookingStatus,
  HostelBookingPayload,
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

/* ============================================================
   BASE URL

   NEXT_PUBLIC_API_URL should point to:
   http://localhost:8000/api/public

   Do not add /public again to endpoint paths below.
   ============================================================ */

const BASE = (
  process.env.NEXT_PUBLIC_API_URL ??
  'http://localhost:8000/api/public'
).replace(/\/+$/, '');

export const api = axios.create({
  baseURL: BASE,
  headers: {
    Accept: 'application/json',
  },
  timeout: 25000,
});

/* ============================================================
   RETRY HELPER

   Retries GET requests and safe lookup requests only.
   Never use for booking creation, payments, uploads or writes.
   ============================================================ */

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

      if (
        err instanceof AxiosError &&
        err.response &&
        err.response.status < 500
      ) {
        throw err;
      }

      if (i < attempts - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, delayMs),
        );
      }
    }
  }

  throw lastErr;
}

/* ============================================================
   HOSTELS
   ============================================================ */

export async function getHostels(): Promise<HostelSummary[]> {
  try {
    const hostels = await withRetry(() =>
      api
        .get<HostelSummary[]>('/hostels')
        .then((response) => response.data),
    );

    return Array.isArray(hostels) ? hostels : [];
  } catch {
    return [];
  }
}

export async function getHostel(
  slug: string,
): Promise<HostelDetail | null> {
  if (
    !slug ||
    slug === 'null' ||
    slug === 'undefined'
  ) {
    return null;
  }

  try {
    const hostel = await withRetry(() =>
      api
        .get<HostelDetail>(
          `/hostels/${encodeURIComponent(slug)}`,
        )
        .then((response) => response.data),
    );

    return hostel ?? null;
  } catch (err) {
    if (
      err instanceof AxiosError &&
      err.response?.status === 404
    ) {
      return null;
    }

    throw err;
  }
}

/* ============================================================
   OUTLETS
   ============================================================ */

export async function getOutlets(): Promise<OutletSummary[]> {
  try {
    const outlets = await withRetry(() =>
      api
        .get<OutletSummary[]>('/outlets')
        .then((response) => response.data),
    );

    return Array.isArray(outlets) ? outlets : [];
  } catch {
    return [];
  }
}

export async function getOutlet(
  slug: string,
): Promise<OutletDetail | null> {
  if (
    !slug ||
    slug === 'null' ||
    slug === 'undefined'
  ) {
    return null;
  }

  try {
    const outlet = await withRetry(() =>
      api
        .get<OutletDetail>(
          `/outlets/${encodeURIComponent(slug)}`,
        )
        .then((response) => response.data),
    );

    return outlet ?? null;
  } catch (err) {
    if (
      err instanceof AxiosError &&
      err.response?.status === 404
    ) {
      return null;
    }

    throw err;
  }
}

/* ============================================================
   TESTIMONIALS
   ============================================================ */

export async function getTestimonials(): Promise<Testimonial[]> {
  try {
    const items = await withRetry(() =>
      api
        .get<Testimonial[]>('/testimonials')
        .then((response) => response.data),
    );

    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

/* ============================================================
   PUBLIC INQUIRIES
   ============================================================ */

export const submitInquiry = (
  payload: Record<string, unknown>,
) =>
  api
    .post('/inquiries', payload)
    .then((response) => response.data);

/* ============================================================
   HOSTEL BOOKING CREATION
   ============================================================ */

export const submitHostelBooking = (
  payload: HostelBookingPayload,
): Promise<BookingResponse> =>
  api
    .post<BookingResponse>(
      '/hostel-bookings',
      payload,
    )
    .then((response) => response.data);

/* ============================================================
   MANUAL PAYMENT PROOF UPLOAD
   ============================================================ */

export const uploadPaymentProof = (
  token: string,
  file: File,
  note?: string,
): Promise<{
  message: string;
  status: string;
}> => {
  const formData = new FormData();

  formData.append('file', file);

  if (note?.trim()) {
    formData.append('note', note.trim());
  }

  return api
    .post<{
      message: string;
      status: string;
    }>(
      `/hostel-bookings/${encodeURIComponent(token)}/payment-proof`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    )
    .then((response) => response.data);
};

/* ============================================================
   MEAL PLAN INQUIRIES
   ============================================================ */

export const submitMealPlanInquiry = (
  payload: Record<string, unknown>,
) =>
  api
    .post('/meal-plan-inquiry', payload)
    .then((response) => response.data);

/* ============================================================
   BOOKING LOOKUP
   ============================================================ */

export const lookupBooking = (
  email: string,
  code: string,
): Promise<BookingStatus> =>
  api
    .post<BookingStatus>(
      '/hostel-bookings/lookup',
      {
        email,
        code,
      },
    )
    .then((response) => response.data);

export const getBookingByToken = (
  token: string,
): Promise<BookingStatus> =>
  withRetry(() =>
    api
      .get<BookingStatus>(
        `/hostel-bookings/t/${encodeURIComponent(token)}`,
      )
      .then((response) => response.data),
  );

export const resendBookingEmail = (
  email: string,
) =>
  api
    .post('/hostel-bookings/resend', { email })
    .then((response) => response.data);

/* ============================================================
   HOSTEL PAYMENTS
   ============================================================ */

export const initiateBookingPayment = (
  inquiryId: number,
): Promise<{
  checkout_url: string;
  tx_ref: string;
}> =>
  api
    .post(
      `/bookings/${inquiryId}/pay`,
    )
    .then((response) => response.data);

export const payMoreOnBooking = (
  token: string,
  amount: number,
): Promise<{
  checkout_url: string;
  tx_ref: string;
}> =>
  api
    .post(
      `/bookings/${encodeURIComponent(token)}/pay-more`,
      { amount },
    )
    .then((response) => response.data);

/* ============================================================
   RECEIPTS
   ============================================================ */

export async function getReceipt(
  token: string,
): Promise<ReceiptData> {
  return withRetry(() =>
    api
      .get<ReceiptData>(
        `/bookings/${encodeURIComponent(token)}/receipt`,
      )
      .then((response) => response.data),
  );
}

/* ============================================================
   PUBLIC SITE SETTINGS
   ============================================================ */

export async function getPublicSettings(): Promise<
  Record<string, string>
> {
  try {
    const settings = await withRetry(() =>
      api
        .get<Record<string, string>>('/settings')
        .then((response) => response.data),
    );

    return settings &&
      typeof settings === 'object'
      ? settings
      : {};
  } catch {
    return {};
  }
}

/* ============================================================
   RESTAURANT ORDERING

   pending (unpaid) → paid → taken → preparing
   → ready → completed
   ============================================================ */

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
  items: Array<{
    menu_item_id: number;
    quantity: number;
    notes?: string;
  }>;
}): Promise<OrderStatus> =>
  api
    .post<OrderStatus>(
      '/restaurant-orders',
      payload,
    )
    .then((response) => response.data);

export const lookupOrder = (
  email: string,
  orderNo: string,
): Promise<OrderStatus> =>
  withRetry(() =>
    api
      .post<OrderStatus>(
        '/restaurant-orders/lookup',
        {
          email,
          order_no: orderNo,
        },
      )
      .then((response) => response.data),
  );

export const getOrderByToken = (
  token: string,
): Promise<OrderStatus> =>
  withRetry(() =>
    api
      .get<OrderStatus>(
        `/restaurant-orders/t/${encodeURIComponent(token)}`,
      )
      .then((response) => response.data),
  );

export const initiateOrderPayment = (
  orderId: number,
): Promise<{
  checkout_url: string;
  tx_ref: string;
}> =>
  api
    .post(
      `/restaurant-orders/${orderId}/pay`,
    )
    .then((response) => response.data);

export const verifyOrderPayment = (
  token: string,
) =>
  withRetry(() =>
    api
      .get(
        `/restaurant-orders/t/${encodeURIComponent(token)}/verify`,
      )
      .then((response) => response.data),
  );

/* ============================================================
   MEAL PLAN SUBSCRIPTIONS
   ============================================================ */

export async function getMealPlanCafes(): Promise<MealPlanCafe[]> {
  try {
    const items = await withRetry(() =>
      api
        .get<MealPlanCafe[]>('/meal-plans')
        .then((response) => response.data),
    );

    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function getMealPlanCafe(
  slug: string,
): Promise<MealPlanCafe | null> {
  if (
    !slug ||
    slug === 'null' ||
    slug === 'undefined'
  ) {
    return null;
  }

  try {
    const cafe = await withRetry(() =>
      api
        .get<MealPlanCafe>(
          `/meal-plans/${encodeURIComponent(slug)}`,
        )
        .then((response) => response.data),
    );

    return cafe ?? null;
  } catch (err) {
    if (
      err instanceof AxiosError &&
      err.response?.status === 404
    ) {
      return null;
    }

    throw err;
  }
}

export const createMealPlanSubscription = (
  payload: {
    outlet_id: number;
    meal_type: MealType;
    months: number;
    start_date: string;
    subscriber_name: string;
    customer_email: string;
    customer_phone: string;
    notes?: string;
  },
): Promise<MealPlanSubscription> =>
  api
    .post<MealPlanSubscription>(
      '/meal-plans/subscribe',
      payload,
    )
    .then((response) => response.data);

export const getMealPlanSubscription = (
  token: string,
): Promise<MealPlanSubscription> =>
  withRetry(() =>
    api
      .get<MealPlanSubscription>(
        `/meal-plans/t/${encodeURIComponent(token)}`,
      )
      .then((response) => response.data),
  );

export const lookupMealPlanSubscription = (
  email: string,
  code: string,
): Promise<MealPlanSubscription> =>
  withRetry(() =>
    api
      .post<MealPlanSubscription>(
        '/meal-plans/lookup',
        {
          email,
          code,
        },
      )
      .then((response) => response.data),
  );

export const initiateMealPlanPayment = (
  subscriptionId: number,
): Promise<{
  checkout_url: string;
  tx_ref: string;
}> =>
  api
    .post(
      `/meal-plans/${subscriptionId}/pay`,
    )
    .then((response) => response.data);

export const verifyMealPlanPayment = (
  token: string,
) =>
  withRetry(() =>
    api
      .get(
        `/meal-plans/t/${encodeURIComponent(token)}/verify`,
      )
      .then((response) => response.data),
  );

/* ============================================================
   CAREERS
   ============================================================ */

export async function getCareers(): Promise<Career[]> {
  try {
    const items = await withRetry(() =>
      api
        .get<Career[]>('/careers')
        .then((response) => response.data),
    );

    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function getCareer(
  slug: string,
): Promise<Career | null> {
  if (
    !slug ||
    slug === 'null' ||
    slug === 'undefined'
  ) {
    return null;
  }

  try {
    return await withRetry(() =>
      api
        .get<Career>(
          `/careers/${encodeURIComponent(slug)}`,
        )
        .then((response) => response.data),
    );
  } catch (err) {
    if (
      err instanceof AxiosError &&
      err.response?.status === 404
    ) {
      return null;
    }

    throw err;
  }
}

/* ============================================================
   CAREER APPLICATIONS
   ============================================================ */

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
  const formData = new FormData();

  formData.append(
    'full_name',
    payload.full_name,
  );

  formData.append(
    'email',
    payload.email,
  );

  formData.append(
    'phone',
    payload.phone,
  );

  if (payload.cover_letter) {
    formData.append(
      'cover_letter',
      payload.cover_letter,
    );
  }

  if (payload.cv) {
    formData.append('cv', payload.cv);
  }

  if (payload.application_letter) {
    formData.append(
      'application_letter',
      payload.application_letter,
    );
  }

  const response =
    await api.post<CareerApplicationResult>(
      `/careers/${careerId}/apply`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    );

  return response.data;
}
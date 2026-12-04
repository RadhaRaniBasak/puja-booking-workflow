import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type Booking = { _id: string; bookingId: string; status: string; devotee: { name: string; phone: string } };
export type Notification = { stage: string; status: string; body: string };

const STAGE_ORDER = ['BOOKING_CONFIRMED', 'PUJA_STARTED', 'PUJA_COMPLETED'] as const;

/** Unique per call, so parallel tests never see each other's rows. */
export const uniqueTag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A valid +91 mobile that is unique enough to search for. */
export const uniquePhone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;

export async function createBooking(
  request: APIRequestContext,
  overrides: Record<string, unknown> = {},
): Promise<Booking> {
  const res = await request.post('/api/bookings', {
    data: {
      devoteeName: `Devotee ${uniqueTag()}`,
      phone: uniquePhone(),
      pujaName: 'Rudrabhishek',
      templeName: 'Kashi Vishwanath',
      pujaDate: '2027-01-10T01:30:00.000Z',
      amount: 2100,
      ...overrides,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).booking;
}

/** Moves a booking forward `steps` stages through the API (as another admin would). */
export async function advanceBy(request: APIRequestContext, booking: Booking, steps: number): Promise<void> {
  for (let i = 0; i < steps; i++) {
    const res = await request.post(`/api/bookings/${booking._id}/advance`, {
      data: { expectedStatus: STAGE_ORDER[i] },
    });
    expect(res.status()).toBe(200);
  }
}

export async function getDetail(
  request: APIRequestContext,
  id: string,
): Promise<{ booking: Booking & { videoUrl?: string }; notifications: Notification[] }> {
  const res = await request.get(`/api/bookings/${id}`);
  expect(res.status()).toBe(200);
  return res.json();
}

export async function openBooking(page: Page, id: string): Promise<void> {
  await page.goto(`/bookings/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** The stepper item marked aria-current="step". */
export const currentStep = (page: Page) => page.locator('li[aria-current="step"]');

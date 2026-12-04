import mongoose from 'mongoose';
import type { ApiErrorStatus } from './api';
import { connectDb } from './db';
import {
  Booking,
  Counter,
  Notification,
  type BookingDoc,
  type NotificationDoc,
} from './models';
import { send } from './whatsapp';
import {
  SEARCH_MAX_LENGTH,
  STAGES,
  STAGE_LABELS,
  TEMPLATES,
  buildTemplateVars,
  escapeRegex,
  isHttpsUrl,
  isIndianPhone,
  isStage,
  next,
  render,
  type Stage,
} from './workflow';

type ServiceFailure = {
  ok: false;
  status: ApiErrorStatus;
  error: string;
  currentStatus?: Stage;
};

type AdvanceResult =
  // `notification` is null only when the stage moved but the message record could not be saved.
  | { ok: true; booking: BookingDoc; notification: NotificationDoc | null }
  | ServiceFailure;

type RetryResult =
  | { ok: true; notification: NotificationDoc }
  | ServiceFailure;

export interface CreateBookingInput {
  bookingId: string;
  devotee: { name: string; phone: string; gotra?: string };
  pujaName: string;
  templeName: string;
  pujaDate: Date | string;
  amount: number;
}

const FIRST_BOOKING_SEQ = 1041;

/** Free-text limits keep rendered WhatsApp messages readable and bounded. */
export const TEXT_LIMITS = { name: 120, pujaName: 120, templeName: 120, gotra: 60, videoUrl: 2048 } as const;

function assertMaxLength(label: string, value: string | undefined, max: number): void {
  if (value && value.trim().length > max) throw new Error(`${label} must be at most ${max} characters`);
}

function fail(status: ApiErrorStatus, error: string, currentStatus?: Stage): ServiceFailure {
  return currentStatus ? { ok: false, status, error, currentStatus } : { ok: false, status, error };
}

async function deliverNotification(
  bookingId: mongoose.Types.ObjectId,
  stage: Stage,
  to: string,
  body: string,
  options?: { simulateFailure?: boolean },
): Promise<NotificationDoc | null> {
  const result = await send(to, body, options).catch((err) => ({
    status: 'FAILED' as const,
    error: err instanceof Error ? err.message : String(err),
  }));

  // The booking write already succeeded. Throwing here would report a false failure
  // (and invite a duplicate booking on create), so log loudly and return null instead.
  try {
    const doc = await Notification.create({
      booking: bookingId,
      stage,
      to,
      body,
      attempts: 1,
      ...result,
    });
    return doc.toObject();
  } catch (err) {
    console.error('Failed to record notification', { bookingId: String(bookingId), stage, err });
    return null;
  }
}

export async function generateNextBookingId(): Promise<string> {
  await connectDb();
  // Pipeline update so a missing counter starts at FIRST_BOOKING_SEQ.
  // A plain `$inc` upsert skips the schema default and would hand out AS-1.
  const counter = await Counter.findByIdAndUpdate(
    'bookingId',
    [{ $set: { seq: { $add: [{ $ifNull: ['$seq', FIRST_BOOKING_SEQ - 1] }, 1] } } }],
    { upsert: true, new: true },
  ).lean();

  if (!counter) throw new Error('Failed to allocate booking id');
  return `AS-${counter.seq}`;
}

export async function createBooking(input: CreateBookingInput): Promise<BookingDoc> {
  await connectDb();

  if (!isIndianPhone(input.devotee.phone)) {
    throw new Error('Phone must be a valid +91 mobile number');
  }
  if (!Number.isInteger(input.amount) || input.amount < 0) {
    throw new Error('Amount must be whole rupees');
  }
  assertMaxLength('Devotee name', input.devotee.name, TEXT_LIMITS.name);
  assertMaxLength('Puja name', input.pujaName, TEXT_LIMITS.pujaName);
  assertMaxLength('Temple name', input.templeName, TEXT_LIMITS.templeName);
  assertMaxLength('Gotra', input.devotee.gotra, TEXT_LIMITS.gotra);

  const pujaDate = typeof input.pujaDate === 'string' ? new Date(input.pujaDate) : input.pujaDate;
  const body = render(
    TEMPLATES.BOOKING_CONFIRMED,
    buildTemplateVars({ ...input, pujaDate }),
  );

  const created = await Booking.create({
    ...input,
    pujaDate,
    status: 'BOOKING_CONFIRMED',
    statusHistory: [{ from: null, to: 'BOOKING_CONFIRMED', at: new Date() }],
  });

  await deliverNotification(created._id, 'BOOKING_CONFIRMED', created.devotee.phone, body);
  return created.toObject();
}

export async function advance(
  id: string,
  expectedStatus: string,
  videoUrl?: string,
  options?: { simulateFailure?: boolean },
): Promise<AdvanceResult> {
  if (!mongoose.Types.ObjectId.isValid(id)) return fail(404, 'Booking not found');

  const to = next(expectedStatus);
  if (!to) return fail(422, 'No next stage');

  const cleanVideoUrl = videoUrl?.trim();
  if (cleanVideoUrl && cleanVideoUrl.length > TEXT_LIMITS.videoUrl) {
    return fail(422, `Video link must be at most ${TEXT_LIMITS.videoUrl} characters`);
  }
  if (to === 'VIDEO_AVAILABLE' && !isHttpsUrl(cleanVideoUrl)) {
    return fail(422, 'A valid https:// video link is required');
  }

  await connectDb();
  const existing = await Booking.findById(id).lean<BookingDoc>();
  if (!existing) return fail(404, 'Booking not found');

  let body: string;
  try {
    body = render(TEMPLATES[to], buildTemplateVars(existing, cleanVideoUrl));
  } catch (err) {
    return fail(422, err instanceof Error ? err.message : 'Template render failed');
  }

  const moved = await Booking.findOneAndUpdate(
    { _id: id, status: expectedStatus },
    {
      $set: { status: to, ...(to === 'VIDEO_AVAILABLE' ? { videoUrl: cleanVideoUrl } : {}) },
      $push: { statusHistory: { from: expectedStatus, to, at: new Date() } },
    },
    { new: true },
  ).lean();

  if (!moved) {
    const latest = await Booking.findById(id).select('status').lean();
    const label = isStage(expectedStatus) ? STAGE_LABELS[expectedStatus] : expectedStatus;
    const current = latest && isStage(latest.status) ? latest.status : undefined;
    return fail(409, `Booking is no longer at ${label}; refresh and try again`, current);
  }

  // Known gap: stage update and notification insert are not in a single transaction.
  // Production path: wrap in a MongoDB session/transaction or use an outbox collection.
  const notification = await deliverNotification(
    moved._id,
    to,
    moved.devotee.phone,
    body,
    options,
  );
  return { ok: true, booking: moved, notification };
}

export async function retryNotification(notificationId: string): Promise<RetryResult> {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    return fail(404, 'Notification not found');
  }

  await connectDb();
  const existing = await Notification.findById(notificationId).lean();
  if (!existing) return fail(404, 'Notification not found');
  if (existing.status === 'SENT') {
    return fail(409, 'Notification was already sent');
  }

  // Claim this attempt before sending: only one concurrent retry can bump `attempts`
  // from the value we read, so a double click never sends the devotee two messages.
  const claimed = await Notification.findOneAndUpdate(
    { _id: notificationId, status: 'FAILED', attempts: existing.attempts },
    { $inc: { attempts: 1 } },
  ).lean();
  if (!claimed) return fail(409, 'A retry is already in progress or the message was sent');

  const result = await send(existing.to, existing.body).catch((err) => ({
    status: 'FAILED' as const,
    error: err instanceof Error ? err.message : String(err),
  }));

  // Update in place rather than inserting a second document to preserve the {booking, stage} unique index
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId },
    {
      $set:
        result.status === 'SENT'
          ? { status: 'SENT', providerMessageId: result.providerMessageId }
          : { status: 'FAILED', error: result.error },
      ...(result.status === 'SENT' ? { $unset: { error: 1 } } : {}),
    },
    { new: true },
  ).lean();

  if (!updated) return fail(409, 'Notification was already sent');
  return { ok: true, notification: updated };
}

interface ListBookingsResult {
  bookings: BookingDoc[];
  counts: Record<'ALL' | Stage, number>;
}

export async function listBookings(params: {
  q?: string;
  status?: string;
}): Promise<ListBookingsResult> {
  await connectDb();

  const searchFilter: Record<string, unknown> = {};
  const trimmedQuery = params.q?.trim().slice(0, SEARCH_MAX_LENGTH);
  if (trimmedQuery) {
    const regex = new RegExp(escapeRegex(trimmedQuery), 'i');
    searchFilter.$or = [
      { bookingId: regex },
      { 'devotee.name': regex },
      { 'devotee.phone': regex },
      { pujaName: regex },
    ];
  }

  const listFilter: Record<string, unknown> = { ...searchFilter };
  if (params.status && isStage(params.status)) {
    listFilter.status = params.status;
  }

  const [bookings, grouped] = await Promise.all([
    Booking.find(listFilter).sort({ pujaDate: 1 }).lean(),
    Booking.aggregate<{ _id: Stage; count: number }>([
      { $match: searchFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts: Record<'ALL' | Stage, number> = {
    ALL: 0,
    BOOKING_CONFIRMED: 0,
    PUJA_STARTED: 0,
    PUJA_COMPLETED: 0,
    VIDEO_AVAILABLE: 0,
  };

  for (const row of grouped) {
    if (STAGES.includes(row._id)) {
      counts[row._id] = row.count;
      counts.ALL += row.count;
    }
  }

  return { bookings, counts };
}

export async function getBookingDetail(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  await connectDb();

  const [booking, notifications] = await Promise.all([
    Booking.findById(id).lean(),
    Notification.find({ booking: id }).sort({ createdAt: 1 }).lean(),
  ]);

  if (!booking) return null;
  return { booking, notifications };
}

export async function listNotifications(params: {
  status?: string;
  stage?: string;
}) {
  await connectDb();

  const filter: Record<string, unknown> = {};
  if (params.status === 'SENT' || params.status === 'FAILED') {
    filter.status = params.status;
  }
  if (params.stage && isStage(params.stage)) {
    filter.stage = params.stage;
  }

  const [rows, grouped] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate<{
        booking: {
          _id: mongoose.Types.ObjectId;
          bookingId: string;
          devotee: { name: string };
          pujaName: string;
        } | null;
      }>('booking', 'bookingId devotee.name pujaName')
      .lean(),
    Notification.aggregate<{ _id: 'SENT' | 'FAILED'; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = { ALL: 0, SENT: 0, FAILED: 0 };
  for (const row of grouped) {
    counts[row._id] = row.count;
    counts.ALL += row.count;
  }

  const notifications = rows.map((row) => ({
    _id: row._id.toString(),
    booking: row.booking ? row.booking._id.toString() : '',
    stage: row.stage,
    to: row.to,
    body: row.body,
    status: row.status,
    attempts: row.attempts,
    providerMessageId: row.providerMessageId,
    error: row.error,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    bookingRef: row.booking
      ? {
          _id: row.booking._id.toString(),
          bookingId: row.booking.bookingId,
          devoteeName: row.booking.devotee.name,
          pujaName: row.booking.pujaName,
        }
      : null,
  }));

  return { notifications, counts };
}

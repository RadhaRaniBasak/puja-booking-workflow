export const STAGES = [
  'BOOKING_CONFIRMED',
  'PUJA_STARTED',
  'PUJA_COMPLETED',
  'VIDEO_AVAILABLE',
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  BOOKING_CONFIRMED: 'Booking Confirmed',
  PUJA_STARTED: 'Puja Started',
  PUJA_COMPLETED: 'Puja Completed',
  VIDEO_AVAILABLE: 'Video Available',
};

export const NEXT_ACTION_LABELS: Partial<Record<Stage, string>> = {
  BOOKING_CONFIRMED: 'Mark Puja Started',
  PUJA_STARTED: 'Mark Puja Completed',
  PUJA_COMPLETED: 'Add video and notify',
};

export const TEMPLATES: Record<Stage, string> = {
  BOOKING_CONFIRMED:
    'Namaste {{devoteeName}}, your {{pujaName}} at {{templeName}} is confirmed for {{pujaDate}}. Booking ID: {{bookingId}}. We will update you here at every step.',
  PUJA_STARTED:
    'Namaste {{devoteeName}}, your {{pujaName}} has begun at {{templeName}}. Pandit ji has taken the sankalp in your name. Booking ID: {{bookingId}}.',
  PUJA_COMPLETED:
    'Namaste {{devoteeName}}, your {{pujaName}} is complete. The video will follow shortly. Booking ID: {{bookingId}}.',
  VIDEO_AVAILABLE:
    'Namaste {{devoteeName}}, the video of your {{pujaName}} is ready: {{videoUrl}}. Thank you for choosing Aaradhya Setu. Booking ID: {{bookingId}}.',
};

const INDIAN_PHONE_REGEX = /^\+91[6-9]\d{9}$/;

const IST_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

export type FilterStatus = 'ALL' | Stage;

/** Longest search the list accepts; the input, the page URL and the API all use it. */
export const SEARCH_MAX_LENGTH = 64;

/** Server-safe: maps a `?status=` query value to a list filter. */
export function normalizeStatusParam(value?: string): FilterStatus {
  return value && isStage(value) ? value : 'ALL';
}

export function next(stage: string): Stage | undefined {
  const index = STAGES.indexOf(stage as Stage);
  return index < 0 ? undefined : STAGES[index + 1];
}

export function render(
  template: string,
  values: Record<string, string | undefined>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = values[key]?.trim();
    if (!val) throw new Error(`Missing ${key}`);
    return val;
  });
}

export function isHttpsUrl(value?: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.length > 0 &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function isIndianPhone(phone: string): boolean {
  return INDIAN_PHONE_REGEX.test(phone.trim());
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function formatIstDate(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) throw new Error('Invalid pujaDate');

  const parts = Object.fromEntries(
    IST_FORMATTER.formatToParts(date).map((part) => [part.type, part.value]),
  );
  const period = (parts.dayPeriod ?? '').toUpperCase();
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} ${period}`;
}

interface TemplateBookingInput {
  bookingId: string;
  devotee: { name: string };
  pujaName: string;
  templeName: string;
  pujaDate: Date | string;
  videoUrl?: string | null;
}

export function buildTemplateVars(
  booking: TemplateBookingInput,
  videoUrl?: string,
): Record<string, string | undefined> {
  return {
    bookingId: booking.bookingId,
    devoteeName: booking.devotee.name,
    pujaName: booking.pujaName,
    templeName: booking.templeName,
    pujaDate: formatIstDate(booking.pujaDate),
    videoUrl: videoUrl?.trim() || booking.videoUrl?.trim(),
  };
}

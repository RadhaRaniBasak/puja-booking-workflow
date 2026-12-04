import { NextRequest, NextResponse } from 'next/server';
import { apiError, readEnumParam, readJsonObject, serverError } from '@/lib/api';
import { TEXT_LIMITS, createBooking, generateNextBookingId, listBookings } from '@/lib/bookings';
import { SEARCH_MAX_LENGTH, STAGES, isIndianPhone } from '@/lib/workflow';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const q = searchParams.get('q') ?? undefined;
    if (q && q.length > SEARCH_MAX_LENGTH) {
      return apiError(422, `Search must be at most ${SEARCH_MAX_LENGTH} characters`);
    }
    const status = readEnumParam(searchParams.get('status'), STAGES);
    if (status === undefined) return apiError(422, `status must be one of ALL, ${STAGES.join(', ')}`);

    const data = await listBookings({ q, status: status ?? undefined });
    return NextResponse.json(data);
  } catch (err) {
    return serverError('GET /api/bookings', err, 'Failed to load bookings');
  }
}

export async function POST(request: Request) {
  try {
    const parsed = await readJsonObject(request);
    if ('response' in parsed) return parsed.response;
    const p = parsed.body;

    const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
    const devoteeName = text(p.devoteeName);
    const phone = text(p.phone);
    const gotra = text(p.gotra);
    const pujaName = text(p.pujaName);
    const templeName = text(p.templeName);
    // Number(null | '' | false) is 0, which would create a free booking; accept only real numbers.
    const amount = typeof p.amount === 'number' ? p.amount : Number.NaN;

    if (!devoteeName || !pujaName || !templeName) {
      return apiError(422, 'Devotee name, puja name, and temple name are required');
    }
    const tooLong = (
      [
        ['Devotee name', devoteeName, TEXT_LIMITS.name],
        ['Puja name', pujaName, TEXT_LIMITS.pujaName],
        ['Temple name', templeName, TEXT_LIMITS.templeName],
        ['Gotra', gotra, TEXT_LIMITS.gotra],
      ] as const
    ).find(([, value, max]) => value.length > max);
    if (tooLong) return apiError(422, `${tooLong[0]} must be at most ${tooLong[2]} characters`);
    if (!isIndianPhone(phone)) {
      return apiError(422, 'Phone must be a valid +91 mobile number (e.g. +919876543210)');
    }
    if (!Number.isInteger(amount) || amount < 0) return apiError(422, 'Amount must be whole rupees');

    const pujaDate = new Date(typeof p.pujaDate === 'string' ? p.pujaDate : '');
    if (Number.isNaN(pujaDate.getTime())) return apiError(422, 'A valid puja date is required');

    const bookingId = await generateNextBookingId();
    const booking = await createBooking({
      bookingId,
      devotee: { name: devoteeName, phone, ...(gotra ? { gotra } : {}) },
      pujaName,
      templeName,
      pujaDate,
      amount,
    });

    return NextResponse.json(
      { booking },
      { status: 201, headers: { Location: `/api/bookings/${booking._id}` } },
    );
  } catch (err) {
    return serverError('POST /api/bookings', err, 'Failed to create booking');
  }
}

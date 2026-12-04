import { NextResponse } from 'next/server';
import { apiError, serverError } from '@/lib/api';
import { getBookingDetail } from '@/lib/bookings';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    // getBookingDetail returns null for malformed ObjectIds too, so both map to 404.
    const detail = await getBookingDetail(id);
    if (!detail) return apiError(404, 'Booking not found');
    return NextResponse.json(detail);
  } catch (err) {
    return serverError('GET /api/bookings/[id]', err, 'Failed to load booking');
  }
}

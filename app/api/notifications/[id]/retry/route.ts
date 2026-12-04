import { NextResponse } from 'next/server';
import { apiError, serverError } from '@/lib/api';
import { retryNotification } from '@/lib/bookings';

export const runtime = 'nodejs';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const result = await retryNotification(id);
    if (!result.ok) return apiError(result.status, result.error);
    return NextResponse.json({ notification: result.notification });
  } catch (err) {
    return serverError('POST /api/notifications/[id]/retry', err, 'Failed to retry notification');
  }
}

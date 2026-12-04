import { NextResponse } from 'next/server';
import { apiError, readJsonObject, serverError } from '@/lib/api';
import { advance } from '@/lib/bookings';
import { isStage } from '@/lib/workflow';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const parsed = await readJsonObject(request);
    if ('response' in parsed) return parsed.response;
    const { expectedStatus, videoUrl, simulateFailure } = parsed.body;

    if (typeof expectedStatus !== 'string' || !isStage(expectedStatus)) {
      return apiError(422, 'expectedStatus must be a workflow stage');
    }
    if (videoUrl !== undefined && typeof videoUrl !== 'string') {
      return apiError(422, 'videoUrl must be a string');
    }
    if (simulateFailure !== undefined && typeof simulateFailure !== 'boolean') {
      return apiError(422, 'simulateFailure must be a boolean');
    }

    const result = await advance(id, expectedStatus, videoUrl, { simulateFailure: simulateFailure === true });
    if (!result.ok) {
      return apiError(result.status, result.error, result.currentStatus);
    }

    return NextResponse.json({ booking: result.booking, notification: result.notification });
  } catch (err) {
    return serverError('POST /api/bookings/[id]/advance', err, 'Failed to advance booking');
  }
}

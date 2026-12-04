import { NextRequest, NextResponse } from 'next/server';
import { apiError, readEnumParam, serverError } from '@/lib/api';
import { listNotifications } from '@/lib/bookings';
import { STAGES } from '@/lib/workflow';

export const runtime = 'nodejs';

const DELIVERY_STATUSES = ['SENT', 'FAILED'] as const;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const status = readEnumParam(searchParams.get('status'), DELIVERY_STATUSES);
    if (status === undefined) return apiError(422, 'status must be one of ALL, SENT, FAILED');
    const stage = readEnumParam(searchParams.get('stage'), STAGES);
    if (stage === undefined) return apiError(422, `stage must be one of ALL, ${STAGES.join(', ')}`);

    const data = await listNotifications({ status: status ?? undefined, stage: stage ?? undefined });
    return NextResponse.json(data);
  } catch (err) {
    return serverError('GET /api/notifications', err, 'Failed to load notifications');
  }
}

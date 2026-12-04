import { NextResponse } from 'next/server';
import type { Stage } from './workflow';

/**
 * Every API error has this one shape: `{ error: { code, message, currentStatus? } }`.
 * Status codes (see README "API contract"):
 *   400 malformed JSON / body not an object · 404 unknown or malformed id
 *   409 stale stage or already-sent message · 422 well-formed but invalid input
 *   500 unexpected server failure (details logged, never returned)
 */
export type ApiErrorStatus = 400 | 404 | 409 | 422 | 500;

const ERROR_CODES = {
  400: 'bad_request',
  404: 'not_found',
  409: 'conflict',
  422: 'validation_error',
  500: 'internal_error',
} as const satisfies Record<ApiErrorStatus, string>;

type ApiErrorBody = {
  error: { code: (typeof ERROR_CODES)[ApiErrorStatus]; message: string; currentStatus?: Stage };
};

export function apiError(
  status: ApiErrorStatus,
  message: string,
  currentStatus?: Stage,
): NextResponse<ApiErrorBody> {
  const error = { code: ERROR_CODES[status], message, ...(currentStatus ? { currentStatus } : {}) };
  return NextResponse.json({ error }, { status });
}

/** Logs the real cause server-side and returns a generic 500. */
export function serverError(route: string, err: unknown, message: string): NextResponse<ApiErrorBody> {
  console.error(`${route} error:`, err);
  return apiError(500, message);
}

/** Parses a JSON object body, or returns the 400 response to send. */
export async function readJsonObject(
  request: Request,
): Promise<{ body: Record<string, unknown> } | { response: NextResponse<ApiErrorBody> }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { response: apiError(400, 'Invalid JSON body') };
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { response: apiError(400, 'Request body must be a JSON object') };
  }
  return { body: body as Record<string, unknown> };
}

/** `null` = param absent or "ALL"; `undefined` = present but not an allowed value. */
export function readEnumParam<T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | null | undefined {
  if (value === null || value === '' || value === 'ALL') return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

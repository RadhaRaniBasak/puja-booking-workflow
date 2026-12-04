// Route-level contract tests: real route handlers + in-memory MongoDB, no HTTP server.
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { NextRequest } from 'next/server';
import { connectDb } from './db';
import { Booking, Counter, Notification } from './models';
import * as bookingsRoute from '../app/api/bookings/route';
import * as bookingRoute from '../app/api/bookings/[id]/route';
import * as advanceRoute from '../app/api/bookings/[id]/advance/route';
import * as notificationsRoute from '../app/api/notifications/route';
import * as retryRoute from '../app/api/notifications/[id]/retry/route';

let mongo: MongoMemoryServer;

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('aaradhya_api_test');
  await connectDb();
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([Booking.deleteMany({}), Notification.deleteMany({}), Counter.deleteMany({})]);
  await Promise.all([Booking.syncIndexes(), Notification.syncIndexes()]);
});

const BASE = 'http://localhost';
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (path: string, body: string) =>
  new Request(`${BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

const VALID_BOOKING = {
  devoteeName: 'Ananya Sharma',
  phone: '+919876543210',
  pujaName: 'Rudrabhishek',
  templeName: 'Kashi Vishwanath',
  pujaDate: '2026-12-12T01:30:00.000Z',
  amount: 2100,
};

async function expectError(res: Response, status: number, code: string, message?: RegExp) {
  assert.equal(res.status, status);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['error'], 'error responses carry only the error object');
  assert.equal(body.error.code, code);
  assert.equal(typeof body.error.message, 'string');
  if (message) assert.match(body.error.message, message);
  return body.error;
}

async function createViaApi(): Promise<string> {
  const res = await bookingsRoute.POST(post('/api/bookings', JSON.stringify(VALID_BOOKING)));
  const { booking } = await res.json();
  return booking._id;
}

describe('POST /api/bookings', () => {
  it('creates with 201 and a Location header', async () => {
    const res = await bookingsRoute.POST(post('/api/bookings', JSON.stringify(VALID_BOOKING)));
    assert.equal(res.status, 201);
    const { booking } = await res.json();
    assert.equal(res.headers.get('Location'), `/api/bookings/${booking._id}`);
    assert.equal(booking.bookingId, 'AS-1041');
  });

  it('returns 400 for malformed JSON and for non-object bodies', async () => {
    await expectError(await bookingsRoute.POST(post('/api/bookings', '{nope')), 400, 'bad_request');
    for (const body of ['null', '[]', '"x"']) {
      await expectError(await bookingsRoute.POST(post('/api/bookings', body)), 400, 'bad_request', /JSON object/);
    }
  });

  it('returns 422 for invalid fields without writing anything', async () => {
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ devoteeName: '' }, /required/],
      [{ phone: '98765' }, /\+91/],
      [{ amount: null }, /whole rupees/],
      [{ amount: '2100' }, /whole rupees/],
      [{ amount: 10.5 }, /whole rupees/],
      [{ pujaDate: 'someday' }, /puja date/],
      [{ gotra: 'g'.repeat(61) }, /Gotra.*60/],
    ];
    for (const [override, message] of cases) {
      const res = await bookingsRoute.POST(post('/api/bookings', JSON.stringify({ ...VALID_BOOKING, ...override })));
      await expectError(res, 422, 'validation_error', message);
    }
    assert.equal(await Booking.countDocuments(), 0);
  });
});

describe('GET /api/bookings', () => {
  it('accepts ALL or a stage and rejects unknown status values', async () => {
    await createViaApi();
    for (const qs of ['', '?status=ALL', '?status=BOOKING_CONFIRMED']) {
      const res = await bookingsRoute.GET(new NextRequest(`${BASE}/api/bookings${qs}`));
      assert.equal(res.status, 200, qs);
    }
    await expectError(await bookingsRoute.GET(new NextRequest(`${BASE}/api/bookings?status=DONE`)), 422, 'validation_error');
  });

  it('treats regex characters in search literally and caps search length', async () => {
    await createViaApi();
    const res = await bookingsRoute.GET(new NextRequest(`${BASE}/api/bookings?q=${encodeURIComponent('.*')}`));
    assert.equal((await res.json()).bookings.length, 0);
    const long = await bookingsRoute.GET(new NextRequest(`${BASE}/api/bookings?q=${'a'.repeat(65)}`));
    await expectError(long, 422, 'validation_error', /64/);
  });
});

describe('GET /api/bookings/:id', () => {
  it('returns 404 for unknown and malformed ids', async () => {
    const req = new Request(`${BASE}/x`);
    await expectError(await bookingRoute.GET(req, params('not-an-id')), 404, 'not_found');
    await expectError(await bookingRoute.GET(req, params(new mongoose.Types.ObjectId().toString())), 404, 'not_found');
  });
});

describe('POST /api/bookings/:id/advance', () => {
  it('validates the body before touching the booking', async () => {
    const id = await createViaApi();
    const path = `/api/bookings/${id}/advance`;
    await expectError(await advanceRoute.POST(post(path, '{'), params(id)), 400, 'bad_request');
    await expectError(await advanceRoute.POST(post(path, '{}'), params(id)), 422, 'validation_error', /expectedStatus/);
    await expectError(
      await advanceRoute.POST(post(path, JSON.stringify({ expectedStatus: 'DONE' })), params(id)),
      422, 'validation_error', /expectedStatus/,
    );
    await expectError(
      await advanceRoute.POST(post(path, JSON.stringify({ expectedStatus: 'BOOKING_CONFIRMED', videoUrl: 1 })), params(id)),
      422, 'validation_error', /videoUrl/,
    );
    await expectError(
      await advanceRoute.POST(post(path, JSON.stringify({ expectedStatus: 'BOOKING_CONFIRMED', simulateFailure: 'yes' })), params(id)),
      422, 'validation_error', /simulateFailure/,
    );
    assert.equal((await Booking.findById(id).lean())?.status, 'BOOKING_CONFIRMED');
  });

  it('advances with 200, then returns 409 with currentStatus inside the error', async () => {
    const id = await createViaApi();
    const body = JSON.stringify({ expectedStatus: 'BOOKING_CONFIRMED' });
    const ok = await advanceRoute.POST(post(`/api/bookings/${id}/advance`, body), params(id));
    assert.equal(ok.status, 200);

    const stale = await advanceRoute.POST(post(`/api/bookings/${id}/advance`, body), params(id));
    const error = await expectError(stale, 409, 'conflict');
    assert.equal(error.currentStatus, 'PUJA_STARTED');
  });
});

describe('GET /api/notifications', () => {
  it('rejects unknown status or stage filters', async () => {
    await createViaApi();
    const ok = await notificationsRoute.GET(new NextRequest(`${BASE}/api/notifications?status=SENT&stage=BOOKING_CONFIRMED`));
    assert.equal((await ok.json()).notifications.length, 1);
    await expectError(await notificationsRoute.GET(new NextRequest(`${BASE}/api/notifications?status=READ`)), 422, 'validation_error');
    await expectError(await notificationsRoute.GET(new NextRequest(`${BASE}/api/notifications?stage=X`)), 422, 'validation_error');
  });
});

describe('POST /api/notifications/:id/retry', () => {
  it('returns 404 for bad ids and 409 for an already-sent message', async () => {
    const req = new Request(`${BASE}/x`, { method: 'POST' });
    await expectError(await retryRoute.POST(req, params('bad')), 404, 'not_found');

    await createViaApi();
    const sent = await Notification.findOne().lean();
    await expectError(await retryRoute.POST(req, params(String(sent?._id))), 409, 'conflict');
  });
});

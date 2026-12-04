import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  advance,
  createBooking,
  generateNextBookingId,
  getBookingDetail,
  listBookings,
  listNotifications,
  retryNotification,
  type CreateBookingInput,
} from './bookings';
import { connectDb } from './db';
import { Booking, Counter, Notification } from './models';

let mongo: MongoMemoryServer;

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('aaradhya_test');
  await connectDb();
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    Booking.deleteMany({}),
    Notification.deleteMany({}),
    Counter.deleteMany({}),
  ]);
  await Promise.all([Booking.syncIndexes(), Notification.syncIndexes()]);
});

let seq = 0;
function bookingInput(overrides: Partial<CreateBookingInput> = {}): CreateBookingInput {
  seq += 1;
  return {
    bookingId: `AS-T${seq}`,
    devotee: { name: 'Ananya Sharma', phone: '+919876543210' },
    pujaName: 'Rudrabhishek',
    templeName: 'Kashi Vishwanath',
    pujaDate: '2026-12-12T01:30:00.000Z',
    amount: 2100,
    ...overrides,
  };
}

async function bookingAt(stage: 'PUJA_STARTED' | 'PUJA_COMPLETED'): Promise<string> {
  const booking = await createBooking(bookingInput());
  const id = booking._id.toString();
  assert.ok((await advance(id, 'BOOKING_CONFIRMED')).ok);
  if (stage === 'PUJA_COMPLETED') assert.ok((await advance(id, 'PUJA_STARTED')).ok);
  return id;
}

describe('generateNextBookingId', () => {
  it('starts after AS-1040 on a fresh database', async () => {
    assert.equal(await generateNextBookingId(), 'AS-1041');
    assert.equal(await generateNextBookingId(), 'AS-1042');
  });

  it('continues from the seeded counter', async () => {
    await Counter.create({ _id: 'bookingId', seq: 1055 });
    assert.equal(await generateNextBookingId(), 'AS-1056');
  });

  it('hands out unique ids under concurrent calls', async () => {
    await Counter.create({ _id: 'bookingId', seq: 1040 });
    const ids = await Promise.all(Array.from({ length: 10 }, () => generateNextBookingId()));
    assert.equal(new Set(ids).size, 10);
  });
});

describe('createBooking', () => {
  it('stores the booking at BOOKING_CONFIRMED and sends one confirmation', async () => {
    const booking = await createBooking(
      bookingInput({ devotee: { name: '  Ananya Sharma ', phone: ' +919876543210 ' } }),
    );

    assert.equal(booking.status, 'BOOKING_CONFIRMED');
    assert.equal(booking.devotee?.phone, '+919876543210');
    assert.equal(booking.devotee?.name, 'Ananya Sharma');
    assert.equal(booking.statusHistory.length, 1);
    assert.equal(booking.statusHistory[0].from, null);

    const notes = await Notification.find({ booking: booking._id }).lean();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].stage, 'BOOKING_CONFIRMED');
    assert.equal(notes[0].status, 'SENT');
    assert.equal(notes[0].to, '+919876543210');
    assert.match(notes[0].body, /12 Dec 2026, 7:00 AM/);
  });

  it('rejects invalid phone, amount and date without writing anything', async () => {
    await assert.rejects(
      createBooking(bookingInput({ devotee: { name: 'A', phone: '9876543210' } })),
      /valid \+91 mobile/,
    );
    await assert.rejects(createBooking(bookingInput({ amount: 10.5 })), /whole rupees/);
    await assert.rejects(createBooking(bookingInput({ amount: -1 })), /whole rupees/);
    await assert.rejects(createBooking(bookingInput({ pujaDate: 'not-a-date' })), /Invalid pujaDate/);

    assert.equal(await Booking.countDocuments(), 0);
    assert.equal(await Notification.countDocuments(), 0);
  });

  it('rejects over-long free-text fields before they reach a WhatsApp message', async () => {
    const long = 'x'.repeat(121);
    await assert.rejects(createBooking(bookingInput({ devotee: { name: long, phone: '+919876543210' } })), /Devotee name.*120/);
    await assert.rejects(createBooking(bookingInput({ pujaName: long })), /Puja name.*120/);
    await assert.rejects(createBooking(bookingInput({ templeName: long })), /Temple name.*120/);
    await assert.rejects(
      createBooking(bookingInput({ devotee: { name: 'A', phone: '+919876543210', gotra: 'g'.repeat(61) } })),
      /Gotra.*60/,
    );
    assert.equal(await Booking.countDocuments(), 0);
  });

  it('rejects a duplicate bookingId', async () => {
    await createBooking(bookingInput({ bookingId: 'AS-2000' }));
    await assert.rejects(createBooking(bookingInput({ bookingId: 'AS-2000' })));
    assert.equal(await Booking.countDocuments(), 1);
  });
});

describe('advance', () => {
  it('moves one stage, records history, and sends the stage notification', async () => {
    const booking = await createBooking(bookingInput());
    const res = await advance(booking._id.toString(), 'BOOKING_CONFIRMED');

    assert.ok(res.ok);
    assert.equal(res.booking.status, 'PUJA_STARTED');
    assert.deepEqual(
      res.booking.statusHistory.map((h) => [h.from, h.to]),
      [
        [null, 'BOOKING_CONFIRMED'],
        ['BOOKING_CONFIRMED', 'PUJA_STARTED'],
      ],
    );
    assert.equal(res.notification?.stage, 'PUJA_STARTED');
    assert.equal(res.notification?.status, 'SENT');
  });

  it('returns 409 with the current status when the expected status is stale', async () => {
    const id = await bookingAt('PUJA_STARTED');
    const stale = await advance(id, 'BOOKING_CONFIRMED');
    assert.ok(!stale.ok);
    assert.equal(stale.status, 409);
    assert.equal(stale.currentStatus, 'PUJA_STARTED');
  });

  it('says the stage changed (not "already moved") when the expected stage is ahead', async () => {
    const booking = await createBooking(bookingInput());
    const res = await advance(booking._id.toString(), 'PUJA_STARTED');
    assert.ok(!res.ok);
    assert.equal(res.status, 409);
    assert.equal(res.currentStatus, 'BOOKING_CONFIRMED');
    assert.match(res.error, /no longer at Puja Started/);
  });

  it('lets only one of two concurrent advances win', async () => {
    const booking = await createBooking(bookingInput());
    const id = booking._id.toString();

    const results = await Promise.all([
      advance(id, 'BOOKING_CONFIRMED'),
      advance(id, 'BOOKING_CONFIRMED'),
    ]);

    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(
      await Notification.countDocuments({ booking: booking._id, stage: 'PUJA_STARTED' }),
      1,
    );
  });

  it('requires an https video link for the final stage and stores it trimmed', async () => {
    const id = await bookingAt('PUJA_COMPLETED');

    for (const bad of [undefined, '', 'http://x.com/v.mp4', 'javascript:alert(1)']) {
      const res = await advance(id, 'PUJA_COMPLETED', bad);
      assert.ok(!res.ok);
      assert.equal(res.status, 422);
    }
    assert.equal((await Booking.findById(id).lean())?.status, 'PUJA_COMPLETED');

    const res = await advance(id, 'PUJA_COMPLETED', '  https://videos.aaradhyasetu.com/v1  ');
    assert.ok(res.ok);
    assert.equal(res.booking.status, 'VIDEO_AVAILABLE');
    assert.equal(res.booking.videoUrl, 'https://videos.aaradhyasetu.com/v1');
    assert.match(res.notification?.body ?? '', /https:\/\/videos\.aaradhyasetu\.com\/v1\./);
  });

  it('returns 404 for unknown or malformed ids and 422 past the last stage', async () => {
    const missing = await advance(new mongoose.Types.ObjectId().toString(), 'BOOKING_CONFIRMED');
    assert.ok(!missing.ok);
    assert.equal(missing.status, 404);

    const malformed = await advance('nope', 'BOOKING_CONFIRMED');
    assert.ok(!malformed.ok);
    assert.equal(malformed.status, 404);

    const done = await advance(new mongoose.Types.ObjectId().toString(), 'VIDEO_AVAILABLE');
    assert.ok(!done.ok);
    assert.equal(done.status, 422);
  });

  it('still advances when WhatsApp delivery fails, and records the failure', async () => {
    const booking = await createBooking(bookingInput());
    const res = await advance(booking._id.toString(), 'BOOKING_CONFIRMED', undefined, {
      simulateFailure: true,
    });

    assert.ok(res.ok);
    assert.equal(res.booking.status, 'PUJA_STARTED');
    assert.equal(res.notification?.status, 'FAILED');
    assert.match(res.notification?.error ?? '', /503/);
  });

  it('reports success with a null notification when the message record cannot be saved', async () => {
    const booking = await createBooking(bookingInput());
    // A pre-existing row trips the {booking, stage} unique index, so the insert fails after the move.
    await Notification.create({
      booking: booking._id, stage: 'PUJA_STARTED', to: '+919876543210', body: 'x', status: 'SENT',
    });

    const res = await advance(booking._id.toString(), 'BOOKING_CONFIRMED');

    assert.ok(res.ok, 'the stage did move, so the caller must not be told it failed');
    assert.equal(res.booking.status, 'PUJA_STARTED');
    assert.equal(res.notification, null);
  });

  it('rejects an over-long video link', async () => {
    const id = await bookingAt('PUJA_COMPLETED');
    const res = await advance(id, 'PUJA_COMPLETED', `https://v.example.com/${'a'.repeat(2048)}`);

    assert.ok(!res.ok);
    assert.equal(res.status, 422);
    assert.match(res.error, /2048/);
  });
});

describe('retryNotification', () => {
  it('re-sends a failed notification in place and bumps attempts', async () => {
    const booking = await createBooking(bookingInput());
    const adv = await advance(booking._id.toString(), 'BOOKING_CONFIRMED', undefined, {
      simulateFailure: true,
    });
    assert.ok(adv.ok);

    const res = await retryNotification(String(adv.notification?._id));
    assert.ok(res.ok);
    assert.equal(res.notification.status, 'SENT');
    assert.equal(res.notification.attempts, 2);
    assert.ok(res.notification.providerMessageId);
    assert.equal(res.notification.error, undefined);
    assert.equal(await Notification.countDocuments({ booking: booking._id }), 2);
  });

  it('refuses to resend a notification that was already sent', async () => {
    const booking = await createBooking(bookingInput());
    const sent = await Notification.findOne({ booking: booking._id }).lean();
    assert.ok(sent);
    const res = await retryNotification(sent._id.toString());
    assert.ok(!res.ok);
    assert.equal(res.status, 409);
  });

  it('returns 404 for unknown or malformed ids', async () => {
    for (const id of ['bad', new mongoose.Types.ObjectId().toString()]) {
      const res = await retryNotification(id);
      assert.ok(!res.ok);
      assert.equal(res.status, 404);
    }
  });
});

describe('listBookings', () => {
  it('searches id, name, phone and puja, treating regex characters literally', async () => {
    await createBooking(
      bookingInput({ bookingId: 'AS-3001', devotee: { name: 'Rohan Kulkarni', phone: '+919800001041' } }),
    );
    await createBooking(bookingInput({ bookingId: 'AS-3002', pujaName: 'Chandi Path (Special)' }));

    assert.equal((await listBookings({ q: 'rohan' })).bookings.length, 1);
    assert.equal((await listBookings({ q: '9800001041' })).bookings.length, 1);
    assert.equal((await listBookings({ q: 'AS-3002' })).bookings.length, 1);
    assert.equal((await listBookings({ q: '(special)' })).bookings.length, 1);
    assert.equal((await listBookings({ q: '.*' })).bookings.length, 0);
    assert.equal((await listBookings({ q: '   ' })).bookings.length, 2);
  });

  it('filters by status but keeps per-stage counts for the whole search', async () => {
    await createBooking(bookingInput());
    await bookingAt('PUJA_STARTED');

    const res = await listBookings({ status: 'PUJA_STARTED' });
    assert.equal(res.bookings.length, 1);
    assert.equal(res.counts.ALL, 2);
    assert.equal(res.counts.BOOKING_CONFIRMED, 1);
    assert.equal(res.counts.PUJA_STARTED, 1);

    assert.equal((await listBookings({ status: 'BOGUS' })).bookings.length, 2);
  });

  it('sorts by puja date ascending', async () => {
    await createBooking(bookingInput({ bookingId: 'AS-LATE', pujaDate: '2026-12-20T00:00:00.000Z' }));
    await createBooking(bookingInput({ bookingId: 'AS-EARLY', pujaDate: '2026-12-01T00:00:00.000Z' }));
    const { bookings } = await listBookings({});
    assert.deepEqual(bookings.map((b) => b.bookingId), ['AS-EARLY', 'AS-LATE']);
  });
});

describe('getBookingDetail and listNotifications', () => {
  it('returns the booking with its notifications in order, or null', async () => {
    const id = await bookingAt('PUJA_STARTED');
    const detail = await getBookingDetail(id);
    assert.ok(detail);
    assert.deepEqual(detail.notifications.map((n) => n.stage), ['BOOKING_CONFIRMED', 'PUJA_STARTED']);

    assert.equal(await getBookingDetail('bad'), null);
    assert.equal(await getBookingDetail(new mongoose.Types.ObjectId().toString()), null);
  });

  it('filters the log by status and stage, with counts and booking refs', async () => {
    const booking = await createBooking(bookingInput({ bookingId: 'AS-4001' }));
    await advance(booking._id.toString(), 'BOOKING_CONFIRMED', undefined, { simulateFailure: true });

    const all = await listNotifications({});
    assert.deepEqual(all.counts, { ALL: 2, SENT: 1, FAILED: 1 });
    assert.equal(all.notifications[0].bookingRef?.bookingId, 'AS-4001');
    assert.equal(typeof all.notifications[0].createdAt, 'string');

    const failed = await listNotifications({ status: 'FAILED' });
    assert.equal(failed.notifications.length, 1);
    assert.equal(failed.notifications[0].stage, 'PUJA_STARTED');

    const byStage = await listNotifications({ stage: 'BOOKING_CONFIRMED' });
    assert.equal(byStage.notifications.length, 1);
  });
});

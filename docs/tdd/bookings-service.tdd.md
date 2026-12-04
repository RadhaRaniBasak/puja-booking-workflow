# Service tests: lib/bookings.ts

**Date:** 2026-12-04

## User journeys

1. As temple ops, I create a booking, so that the devotee gets a WhatsApp confirmation.
2. As temple ops, I move a booking forward one stage at a time, so that the devotee is notified at each step and stale tabs cannot double-advance.
3. As temple ops, I must attach an https video link before marking a booking "Video Available".
4. As temple ops, I retry failed WhatsApp notifications without creating duplicates.
5. As temple ops, I search and filter bookings and the notification log.
6. As temple ops, new bookings get sequential IDs starting at AS-1041.

## Setup

- Runner: Node's built-in `node:test` via `tsx` (`npm test` runs `lib/*.test.ts`).
- Database: `mongodb-memory-server` (new dev dependency), one throwaway database per run.

## RED

`npm test` reported 28 tests, 27 pass, 1 fail:

```
not ok 1 - starts after AS-1040 on a fresh database
  'AS-1' !== 'AS-1041'
```

Cause: `Counter.findByIdAndUpdate('bookingId', { $inc: { seq: 1 } }, { upsert: true })`. Mongoose does not apply the schema default (`seq: 1040`) to a path that the update modifies, so the upsert creates `seq: 1`. The `?? 1041` fallback in the code could never run. This only affects databases where `npm run seed` has not run, because the seed sets `seq` to 1055.

## GREEN

Fix (`lib/bookings.ts`, `generateNextBookingId`): use a pipeline update, `seq = ($seq ?? 1040) + 1`. It stays atomic, and a concurrency test checks that 10 parallel calls return unique IDs.

`npm test` then reported 28 tests, 28 pass, 0 fail.

## Test specification

| # | What is guaranteed | Test | Result |
|---|---|---|---|
| 1 | A fresh database issues AS-1041, then AS-1042 | generateNextBookingId › starts after AS-1040 | PASS (was RED) |
| 2 | Seeded counter continues (1055 → AS-1056) | › continues from the seeded counter | PASS |
| 3 | Concurrent ID generation never repeats | › hands out unique ids under concurrent calls | PASS |
| 4 | Create stores BOOKING_CONFIRMED, trims fields, sends 1 IST-formatted confirmation | createBooking › stores the booking… | PASS |
| 5 | Invalid phone, amount or date throws and writes nothing | › rejects invalid phone, amount and date | PASS |
| 6 | Duplicate bookingId is rejected | › rejects a duplicate bookingId | PASS |
| 7 | Advance moves one stage, appends history, sends the stage notification | advance › moves one stage… | PASS |
| 8 | Stale expected status returns 409 with currentStatus | › returns 409… | PASS |
| 9 | Two concurrent advances: exactly one wins, one notification | › lets only one of two concurrent advances win | PASS |
| 10 | Final stage needs an https link; link stored trimmed | › requires an https video link… | PASS |
| 11 | 404 for unknown or malformed id; 422 past the last stage | › returns 404… | PASS |
| 12 | Delivery failure still advances; FAILED notification recorded | › still advances when WhatsApp delivery fails… | PASS |
| 13 | Retry updates the FAILED notification in place, attempts=2, error cleared | retryNotification › re-sends… | PASS |
| 14 | Already-SENT notification cannot be retried (409) | › refuses to resend… | PASS |
| 15 | Retry 404 for unknown or malformed id | › returns 404… | PASS |
| 16 | Search covers id, name, phone and puja; regex characters treated literally | listBookings › searches… | PASS |
| 17 | Status filter narrows the list; counts cover the whole search | › filters by status… | PASS |
| 18 | List sorted by puja date ascending | › sorts by puja date ascending | PASS |
| 19 | Detail returns notifications in order; null for missing | getBookingDetail… | PASS |
| 20 | Notification log filters, counts, bookingRef | listNotifications… | PASS |

## Coverage (`npm run test:coverage`)

| file | line % | branch % | funcs % |
|---|---|---|---|
| bookings.ts | 98.22 | 86.11 | 85.00 |
| workflow.ts | 100.00 | 92.31 | 86.96 |
| all lib | 97.76 | 85.82 | 83.02 |

## Known gaps

- **Booking update and notification insert are not one transaction.** This is documented in `advance()` in `lib/bookings.ts`.
- React components have no unit tests. The Playwright specs in `e2e/` cover them through the UI.

Fixed after these tests were first written: `retryNotification` now claims the attempt before sending, so concurrent retries send once ([ADR 0008](../adr/0008-claim-before-retry.md)); route handlers are tested in `lib/api.test.ts`; `tsc --noEmit` and ESLint pass.

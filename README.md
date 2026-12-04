# Aaradhya Setu: Puja Booking Workflow

An admin tool that moves each puja booking through four stages and sends the devotee a mock WhatsApp message at every move.

![Booking detail page: stage stepper on the left, WhatsApp message history on the right](docs/screenshots/booking-detail.png)

*Booking `AS-1053` from the seed data at 1440×900: all four stages reached, four messages sent.*

| Bookings list (desktop) | Booking detail mid-workflow (desktop) | Bookings list (mobile, 390×844) |
|---|---|---|
| <img src="docs/screenshots/bookings-list-desktop.png" alt="Bookings list: search box, stage chips with counts, table of seeded bookings" width="320"> | <img src="docs/screenshots/booking-detail-chat-desktop.png" alt="Booking AS-1049 at Puja Completed: stepper, Add video and notify button, three WhatsApp messages" width="320"> | <img src="docs/screenshots/bookings-list-mobile.png" alt="Bookings list on a phone: stacked booking cards with stage badges" width="140"> |

## Contents

1. [What it does](#what-it-does)
2. [Quick start](#quick-start)
3. [How it works](#how-it-works)
4. [Workflow rules](#workflow-rules)
5. [Messages](#messages)
6. [Data model](#data-model)
7. [API](#api)
8. [Screens](#screens)
9. [Project structure](#project-structure)
10. [Testing](#testing)
11. [Requirements coverage](#requirements-coverage)
12. [Decisions and trade-offs](#decisions-and-trade-offs)
13. [Known gaps and next steps](#known-gaps-and-next-steps)

## What it does

Each booking moves one step at a time through four stages. Each move sends one WhatsApp message (mocked) to the devotee's phone and stores the exact text that was sent.

| # | Stage (`status` value) | How the booking gets here | Message sent |
|---|---|---|---|
| 1 | `BOOKING_CONFIRMED` | The booking is created (`+ New booking` or `POST /api/bookings`) | Confirmation with puja, temple, date in IST and booking ID |
| 2 | `PUJA_STARTED` | **Mark Puja Started** | The puja has begun and the pandit has taken the sankalp |
| 3 | `PUJA_COMPLETED` | **Mark Puja Completed** | The puja is complete and the video will follow |
| 4 | `VIDEO_AVAILABLE` | **Add video and notify** (needs an `https://` link) | The video link |

The mock sender is `lib/whatsapp.ts`. It returns a fake `providerMessageId` (`mock_wamid_<8 hex>`), or a failure when asked to simulate one. Nothing leaves the machine.

## Quick start

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20.6 or later | `npm run seed` uses Node's `--env-file` flag (added in 20.6). Verified on 22.23.2. |
| npm | Comes with Node | `package-lock.json` is committed |
| MongoDB | 4.2 or later | Atlas or local. The booking ID counter uses an update pipeline (4.2+). Verified on 7.0.24. |
| Chromium for Playwright | Installed by `npx playwright install chromium` | E2E tests only |

Unit and e2e tests do not need your MongoDB. They start their own throwaway server with `mongodb-memory-server`, which downloads a `mongod` binary the first time it runs (internet needed once).

### Environment variables

| Variable | Where | Required | Default | Used by |
|---|---|---|---|---|
| `MONGODB_URI` | `.env.local` | Yes, for `dev`, `start` and `seed` | none | `lib/db.ts`. If it is missing, the first DB call throws `MONGODB_URI is not set in environment variables`. |
| `E2E_PORT` | shell | No | `3200` | `playwright.config.ts`, `e2e/server.mjs` |
| `E2E_SKIP_BUILD` | shell | No | unset | `e2e/server.mjs` skips `next build` when set (reuses the last build) |
| `CI` | shell | No | unset | `playwright.config.ts`: 1 worker, 1 retry, `forbidOnly`, HTML report |

`.env.local` is git-ignored. `.env.example` is the committed template and holds an Atlas-style placeholder.

### Install, seed, run, test

```bash
npm install
cp .env.example .env.local
# Edit MONGODB_URI in .env.local. For a local server:
# MONGODB_URI="mongodb://127.0.0.1:27017/aaradhya_setu"
```

> **Warning:** `npm run seed` deletes every booking and notification in the target database before it inserts the samples.

```bash
npm run seed        # prints: Seeded 15 bookings and 36 notifications.
npm run dev         # http://localhost:3000
```

```bash
npm test            # 43 unit and service tests (in-memory MongoDB)
npm run lint
npx tsc --noEmit
npx playwright install chromium   # first time only
npm run test:e2e    # stop `npm run dev` first: both use .next/
```

The seed makes 15 bookings: 4 at `BOOKING_CONFIRMED`, 4 at `PUJA_STARTED`, 4 at `PUJA_COMPLETED` and 3 at `VIDEO_AVAILABLE`. It goes through `createBooking()` and `advance()`, so every seeded booking has real `statusHistory` and messages. Seeded IDs are `AS-1041` to `AS-1055`. The next booking created gets `AS-1056`.

## How it works

### Stages

```mermaid
stateDiagram-v2
    [*] --> BOOKING_CONFIRMED: created, sends confirmation
    BOOKING_CONFIRMED --> PUJA_STARTED: advance, sends puja begun
    PUJA_STARTED --> PUJA_COMPLETED: advance, sends puja complete
    PUJA_COMPLETED --> VIDEO_AVAILABLE: advance with https videoUrl, sends link
    VIDEO_AVAILABLE --> [*]
```

There is no edge back and no edge that skips a stage. `next()` in `lib/workflow.ts` is the only source of the next stage.

### One advance request

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant UI as BookingDetailClient<br/>+ ConfirmAdvanceSheet
    participant API as POST /api/bookings/:id/advance
    participant Svc as lib/bookings.ts advance()
    participant DB as MongoDB
    participant WA as lib/whatsapp.ts send()

    Admin->>UI: Mark Puja Started
    UI->>UI: render() preview from lib/workflow.ts
    Admin->>UI: Send and update
    UI->>API: { expectedStatus: "BOOKING_CONFIRMED" }
    API->>API: body is a JSON object, expectedStatus is a stage,<br/>videoUrl is a string, simulateFailure is a boolean
    API->>Svc: advance(id, expectedStatus, videoUrl, options)
    Svc->>Svc: to = next(expectedStatus), check https link for the last step
    Svc->>DB: findById(id)
    Svc->>Svc: render(TEMPLATES[to]) (422 if a placeholder is empty)
    Svc->>DB: findOneAndUpdate({ _id, status: expectedStatus },<br/>$set status, $push statusHistory)
    alt no document matched (someone else moved it)
        Svc->>DB: findById(id).select("status")
        Svc-->>API: 409 + currentStatus
        API-->>UI: 409 { error: { code: "conflict", currentStatus } }
        UI->>API: GET /api/bookings/:id (refresh)
        UI-->>Admin: "Already moved to Puja Started. Refreshed."
    else matched
        Svc->>WA: send(phone, body, { simulateFailure })
        WA-->>Svc: SENT + providerMessageId, or FAILED + error
        Svc->>DB: Notification.create({ booking, stage, body, status, ... })
        Svc-->>API: { booking, notification }
        API-->>UI: 200
        UI-->>Admin: success toast, or "send failed, use Retry"
    end
```

| Layer | Files | Job |
|---|---|---|
| Rules (no DB) | `lib/workflow.ts` | Stage order, labels, templates, `render()`, validators, IST date format. Imported by server and browser. |
| Service | `lib/bookings.ts` | The only place that writes bookings and notifications |
| HTTP | `app/api/**/route.ts`, `lib/api.ts` | Parse and validate input, map results to status codes and one error shape |
| UI | `app/**/page.tsx`, `components/` | Client components that call the API with `fetch` |

A 13-step walkthrough of this flow is in `.tours/advance-flow.tour` (open it with the CodeTour VS Code extension).

## Workflow rules

### Forward only

| Rule | Where it is enforced |
|---|---|
| The client never sends a target stage. It sends the stage it is looking at (`expectedStatus`). The server works out the next one. | `app/api/bookings/[id]/advance/route.ts`, `next()` in `lib/workflow.ts` |
| Moving past `VIDEO_AVAILABLE` returns `422 No next stage`. | `advance()` in `lib/bookings.ts` |
| Every move appends `{ from, to, at }` to `statusHistory`. | Same `findOneAndUpdate` as the status change |
| `status` must be one of the four stages. | Mongoose `enum` in `lib/models.ts` |

### Video link

| Rule | Where |
|---|---|
| Required only for the step to `VIDEO_AVAILABLE` | `advance()` |
| Must parse as a URL with protocol `https:`, a host, and no username or password | `isHttpsUrl()` in `lib/workflow.ts` |
| Trimmed, at most 2048 characters (`TEXT_LIMITS.videoUrl`) | `advance()` |
| Saved on the booking in the same write as the stage change | `$set: { status, videoUrl }` |
| The confirm sheet checks it with the same `isHttpsUrl()` and sends no request if it fails | `components/ConfirmAdvanceSheet.tsx` |

Wrong link → `422 A valid https:// video link is required`. The booking does not change.

### Double-click guard

Two clicks, two tabs or two admins can send the same advance at once. Three layers make sure only one goes through:

| Layer | What it does | What it stops |
|---|---|---|
| Disabled button | `submitting` disables **Send and update** and blocks closing the sheet until the request ends | A double click in one tab |
| `expectedStatus` + conditional update | `findOneAndUpdate({ _id: id, status: expectedStatus }, …)` is one atomic MongoDB operation. The first request matches. The second finds the status already changed, matches nothing and gets `409` with `currentStatus`. Only the winner calls `send()`. | Two tabs or two admins. Also a stale tab that is behind. |
| Unique index `{ booking: 1, stage: 1 }` on `notifications` | A second message record for the same booking and stage fails to insert | A duplicate message record, if code ever skipped the conditional update |

The unique index guards the *record*. The conditional update is what guards the *send*, because `send()` runs before the insert. The service test `lets only one of two concurrent advances win` and the e2e test `e2e/double-advance.spec.ts` both check that only one advance succeeds and only one message is stored. The e2e test also checks the 200 and 409 status codes.

Retries have the same kind of guard. `retryNotification()` first claims the attempt with `findOneAndUpdate({ _id, status: 'FAILED', attempts: <value read> }, { $inc: { attempts: 1 } })`. A second retry that read the same `attempts` gets `409 A retry is already in progress or the message was sent`.

## Messages

### Templates

From `TEMPLATES` in `lib/workflow.ts`:

| Stage | Template |
|---|---|
| `BOOKING_CONFIRMED` | `Namaste {{devoteeName}}, your {{pujaName}} at {{templeName}} is confirmed for {{pujaDate}}. Booking ID: {{bookingId}}. We will update you here at every step.` |
| `PUJA_STARTED` | `Namaste {{devoteeName}}, your {{pujaName}} has begun at {{templeName}}. Pandit ji has taken the sankalp in your name. Booking ID: {{bookingId}}.` |
| `PUJA_COMPLETED` | `Namaste {{devoteeName}}, your {{pujaName}} is complete. The video will follow shortly. Booking ID: {{bookingId}}.` |
| `VIDEO_AVAILABLE` | `Namaste {{devoteeName}}, the video of your {{pujaName}} is ready: {{videoUrl}}. Thank you for choosing Aaradhya Setu. Booking ID: {{bookingId}}.` |

### Placeholders

`buildTemplateVars()` builds the values. `render()` replaces each `{{name}}`.

| Placeholder | Value |
|---|---|
| `{{devoteeName}}` | `devotee.name` |
| `{{pujaName}}` | `pujaName` |
| `{{templeName}}` | `templeName` |
| `{{pujaDate}}` | `pujaDate` in Asia/Kolkata, e.g. `5 Dec 2026, 7:00 AM` (`formatIstDate()`) |
| `{{bookingId}}` | `bookingId`, e.g. `AS-1053` |
| `{{videoUrl}}` | The link from the request, or the one saved on the booking |

Rules:

- Every value is trimmed. A missing or blank value throws `Missing <name>`. No message goes out with a gap.
- The message is rendered **before** the stage changes. A render error returns `422` and nothing is written.
- The rendered text is stored in `notifications.body`. The history shows what was sent, even if a template changes later.
- The confirm sheet calls the same `render()` in the browser, so the preview is the exact text. Before a link is typed, it shows `https://...` in its place.
- Free-text length limits keep messages bounded: name, puja and temple at most 120 characters, gotra at most 60 (`TEXT_LIMITS`).

### When a send fails

| Case | Stage | Message record | API response | UI |
|---|---|---|---|---|
| `send()` returns `FAILED` or throws | Moved | `status: "FAILED"`, `error` set, `attempts: 1` | `200`, `notification.status` is `FAILED` | Warning toast: *Moved to … but WhatsApp send failed. Use Retry in chat.* A red **Retry send** button appears on the bubble. |
| Retry succeeds | Unchanged | Same document updated: `status: "SENT"`, `providerMessageId` set, `error` removed, `attempts` + 1 | `200` | *Message resent and marked Sent.* |
| Retry fails again | Unchanged | Same document: `error` updated, `attempts` + 1 | `200`, still `FAILED` | Error toast. Retry stays available. |
| Retry on a `SENT` message | Unchanged | Unchanged | `409 Notification was already sent` | Error toast with that text |
| Saving the message record fails after the stage moved | Moved | None (cause logged with `console.error`) | `200` with `notification: null` | Error toast: *…the WhatsApp message could not be recorded.* |

The stage tracks what happened at the temple. A failed message does not undo it. Retry resends the stored `body`. It does not render the template again.

To see a failure, tick **Simulate WhatsApp send failure** in the confirm sheet. This sends `simulateFailure: true`.

## Data model

Mongoose models are in `lib/models.ts`. There are three collections: the two below and a small counter.

### `bookings` (model `Booking`)

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `bookingId` | String | Required, unique, trimmed, e.g. `AS-1041` |
| `devotee.name` | String | Required, trimmed, max 120 (service check) |
| `devotee.phone` | String | Required, trimmed, must match `^\+91[6-9]\d{9}$` (service check) |
| `devotee.gotra` | String | Optional, trimmed, max 60 (service check) |
| `pujaName` | String | Required, trimmed, max 120 (service check) |
| `templeName` | String | Required, trimmed, max 120 (service check) |
| `pujaDate` | Date | Required. Past dates are allowed. |
| `amount` | Number | Required, whole rupees, ≥ 0 |
| `status` | String | One of the four stages, default `BOOKING_CONFIRMED` |
| `videoUrl` | String | Optional, trimmed. Set on the move to `VIDEO_AVAILABLE`. |
| `statusHistory[]` | `{ from, to, at }` | `from` is a stage or `null` (creation). `to` is a stage. `at` is a Date. |
| `createdAt`, `updatedAt` | Date | Mongoose `timestamps` |

| Index | Why |
|---|---|
| `{ _id: 1 }` | Default |
| `{ bookingId: 1 }` unique | One booking per human-readable ID |
| `{ status: 1 }` | Stage filter and per-stage counts |

### `notifications` (model `Notification`)

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `booking` | ObjectId → `Booking` | Required |
| `stage` | String | The stage this message announces |
| `to` | String | Required, the devotee phone at send time |
| `body` | String | Required, the rendered text |
| `status` | String | `SENT` or `FAILED` |
| `attempts` | Number | Required, ≥ 1, default 1 |
| `providerMessageId` | String | Set when `SENT` |
| `error` | String | Set when `FAILED`, removed on a successful retry |
| `createdAt` | Date | Mongoose `timestamps` (no `updatedAt`) |

| Index | Why |
|---|---|
| `{ _id: 1 }` | Default |
| `{ booking: 1 }` | Load the history for one booking |
| `{ booking: 1, stage: 1 }` unique | At most one message record per booking per stage |
| `{ providerMessageId: 1 }` sparse | Look up a message from a future delivery webhook |

### `counters` (model `Counter`)

| Field | Type | Rules |
|---|---|---|
| `_id` | String | `"bookingId"` |
| `seq` | Number | Last number handed out |

`generateNextBookingId()` raises `seq` atomically and returns `AS-<seq>`. On an empty database the first ID is `AS-1041`.

## API

All routes run on the Node.js runtime. Request and response bodies are JSON.

### Errors

Every error has one shape, built by `apiError()` in `lib/api.ts`:

```json
{ "error": { "code": "conflict", "message": "Booking is no longer at Booking Confirmed; refresh and try again", "currentStatus": "PUJA_STARTED" } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `bad_request` | Body is not valid JSON, or not a JSON object |
| 404 | `not_found` | Unknown or malformed id |
| 409 | `conflict` | Stale `expectedStatus` (adds `currentStatus`), or a retry on a message that is sent or being retried |
| 422 | `validation_error` | Well-formed request with invalid values, or no next stage |
| 500 | `internal_error` | Unexpected failure. The cause is logged on the server, never returned. |

The examples below are real responses from the seeded app. Some fields are cut where marked `…`.

### `GET /api/bookings`

List and search bookings, sorted by `pujaDate` ascending. No pagination.

| Query | Rules |
|---|---|
| `q` | Optional. At most 64 characters. Case-insensitive substring match on `bookingId`, `devotee.name`, `devotee.phone` and `pujaName`. Regex characters are escaped. |
| `status` | Optional. `ALL` or a stage. |

`counts` reflect the search but ignore `status`, so every stage chip shows its own count.

```json
{
  "bookings": [
    { "_id": "6b12ff813585bc3afa2eb51b", "bookingId": "AS-1053",
      "devotee": { "name": "Abhishek Mishra", "phone": "+919800001053", "gotra": "Bharadwaj" },
      "pujaName": "Rudrabhishek", "templeName": "Kashi Vishwanath",
      "pujaDate": "2026-12-05T01:30:00.000Z", "amount": 2100, "status": "VIDEO_AVAILABLE",
      "videoUrl": "https://videos.aaradhyasetu.com/puja/as-1053",
      "statusHistory": [ { "from": null, "to": "BOOKING_CONFIRMED", "at": "2026-12-04T17:59:29.030Z" }, "…" ],
      "createdAt": "…", "updatedAt": "…", "__v": 0 }
  ],
  "counts": { "ALL": 1, "BOOKING_CONFIRMED": 0, "PUJA_STARTED": 0, "PUJA_COMPLETED": 0, "VIDEO_AVAILABLE": 1 }
}
```

| Status | When |
|---|---|
| 200 | OK |
| 422 | `q` longer than 64, or unknown `status` |
| 500 | Database error |

### `POST /api/bookings`

Create a booking at `BOOKING_CONFIRMED` and send the confirmation message. The server assigns `bookingId`.

```json
{
  "devoteeName": "Aarav Sharma",
  "phone": "+919876543210",
  "gotra": "Kashyap",
  "pujaName": "Rudrabhishek",
  "templeName": "Kashi Vishwanath",
  "pujaDate": "2026-12-20T01:30:00.000Z",
  "amount": 2100
}
```

| Field | Rules |
|---|---|
| `devoteeName`, `pujaName`, `templeName` | Required strings, trimmed, at most 120 characters |
| `gotra` | Optional string, at most 60 characters |
| `phone` | `+91` followed by a 10-digit mobile starting 6–9 |
| `pujaDate` | String that `new Date()` can parse |
| `amount` | JSON number, whole, ≥ 0. Strings such as `"100"` are rejected. |

Response `201` with a `Location: /api/bookings/<_id>` header:

```json
{
  "booking": {
    "_id": "6b12ffdcf7cd3bb27e9342c8", "bookingId": "AS-1057",
    "devotee": { "name": "Aarav Sharma", "phone": "+919876543210", "gotra": "Kashyap" },
    "pujaName": "Rudrabhishek", "templeName": "Kashi Vishwanath",
    "pujaDate": "2026-12-20T01:30:00.000Z", "amount": 2100, "status": "BOOKING_CONFIRMED",
    "statusHistory": [ { "from": null, "to": "BOOKING_CONFIRMED", "at": "2026-12-04T18:01:00.349Z" } ],
    "createdAt": "…", "updatedAt": "…", "__v": 0
  }
}
```

The confirmation message is not in this response. Fetch it with `GET /api/bookings/:id`.

| Status | When |
|---|---|
| 201 | Created |
| 400 | Invalid JSON or not an object |
| 422 | Missing field, too long, bad phone, bad amount or bad date. Example: `Phone must be a valid +91 mobile number (e.g. +919876543210)` |
| 500 | Database error |

### `GET /api/bookings/:id`

One booking and its messages, oldest first. `:id` is the MongoDB `_id`, not `AS-…`.

```json
{
  "booking": { "_id": "…", "bookingId": "AS-1053", "status": "VIDEO_AVAILABLE", "…": "…" },
  "notifications": [
    { "_id": "…", "booking": "…", "stage": "BOOKING_CONFIRMED", "to": "+919800001053",
      "body": "Namaste Abhishek Mishra, your Rudrabhishek at Kashi Vishwanath is confirmed for 5 Dec 2026, 7:00 AM. Booking ID: AS-1053. We will update you here at every step.",
      "status": "SENT", "attempts": 1, "providerMessageId": "mock_wamid_40d3230e", "createdAt": "…" }
  ]
}
```

| Status | When |
|---|---|
| 200 | Found |
| 404 | Unknown or malformed id |
| 500 | Database error |

### `POST /api/bookings/:id/advance`

Move one stage forward and send that stage's message.

```json
{ "expectedStatus": "PUJA_COMPLETED", "videoUrl": "https://videos.example.com/as-1041", "simulateFailure": false }
```

| Field | Rules |
|---|---|
| `expectedStatus` | Required. The stage the client believes the booking is at. |
| `videoUrl` | Optional string. Required and `https://` when moving to `VIDEO_AVAILABLE`. At most 2048 characters. |
| `simulateFailure` | Optional boolean. `true` makes the mock sender fail. |

Response `200`:

```json
{
  "booking": { "_id": "6b12ff803585bc3afa2eb4bb", "bookingId": "AS-1041", "status": "VIDEO_AVAILABLE",
               "videoUrl": "https://videos.example.com/as-1041", "statusHistory": [ "…4 entries…" ], "…": "…" },
  "notification": {
    "_id": "6b12ffd9f7cd3bb27e9342bd", "booking": "6b12ff803585bc3afa2eb4bb", "stage": "VIDEO_AVAILABLE",
    "to": "+919800001041",
    "body": "Namaste Rohan Kulkarni, the video of your Rudrabhishek is ready: https://videos.example.com/as-1041. Thank you for choosing Aaradhya Setu. Booking ID: AS-1041.",
    "status": "SENT", "attempts": 1, "providerMessageId": "mock_wamid_3e232841",
    "createdAt": "2026-12-04T18:00:57.317Z", "__v": 0
  }
}
```

With `simulateFailure: true` the stage still moves and the notification comes back with `"status": "FAILED", "error": "Simulated WhatsApp provider timeout (503)"`.

| Status | When | Example message |
|---|---|---|
| 200 | Moved. `notification` is `null` if the message record could not be saved. | |
| 400 | Invalid JSON or not an object | `Invalid JSON body` |
| 404 | Unknown or malformed id | `Booking not found` |
| 409 | Booking is not at `expectedStatus` (`currentStatus` included) | `Booking is no longer at Booking Confirmed; refresh and try again` |
| 422 | Bad field type, no next stage, bad or missing video link, empty placeholder | `No next stage`, `A valid https:// video link is required` |
| 500 | Database error | `Failed to advance booking` |

### `GET /api/notifications`

The newest 100 messages across all bookings, with the booking they belong to.

| Query | Rules |
|---|---|
| `status` | Optional. `ALL`, `SENT` or `FAILED`. |
| `stage` | Optional. `ALL` or a stage. |

`counts` cover all messages and ignore both filters.

```json
{
  "notifications": [
    { "_id": "6b12ffd9f7cd3bb27e9342c1", "booking": "6b12ff803585bc3afa2eb4bf", "stage": "PUJA_STARTED",
      "to": "+919800001042", "body": "Namaste Meera Chatterjee, your Baglamukhi Puja has begun at Kamakhya Temple. …",
      "status": "SENT", "attempts": 2, "providerMessageId": "mock_wamid_9308874d", "createdAt": "2026-12-04T18:00:57.548Z",
      "bookingRef": { "_id": "6b12ff803585bc3afa2eb4bf", "bookingId": "AS-1042", "devoteeName": "Meera Chatterjee", "pujaName": "Baglamukhi Puja" } }
  ],
  "counts": { "ALL": 36, "SENT": 36, "FAILED": 0 }
}
```

| Status | When |
|---|---|
| 200 | OK |
| 422 | Unknown `status` or `stage` |
| 500 | Database error |

### `POST /api/notifications/:id/retry`

Resend a `FAILED` message. No body. The same document is updated.

```json
{
  "notification": { "_id": "6b12ffd9f7cd3bb27e9342c1", "stage": "PUJA_STARTED", "status": "SENT", "attempts": 2,
                    "providerMessageId": "mock_wamid_9308874d", "…": "…" }
}
```

| Status | When | Example message |
|---|---|---|
| 200 | Resent. `status` may still be `FAILED` if the send failed again. | |
| 404 | Unknown or malformed id | `Notification not found` |
| 409 | Already sent, or another retry claimed it first | `Notification was already sent` |
| 500 | Database error | `Failed to retry notification` |

## Screens

All screens are client components. They load data with `fetch` and `cache: 'no-store'`.

| Screen | What it does |
|---|---|
| `/` Bookings | Search box (`/` focuses it, 200 ms debounce, max 64 characters). Stage chips with counts. `q` and `status` are kept in the URL, so a link reopens the same view. Table on wide screens, cards on phones. **+ New booking** opens the create modal. |
| Create modal | Name, WhatsApp phone, gotra, puja, temple, date and time (entered as IST), amount. Checks phone and amount in the browser, then the server checks everything. On success it opens the new booking. |
| `/bookings/[id]` Booking detail | Header with ID (copy button), stage badge, phone, gotra, amount, puja, temple, IST date. Stepper with the time each stage was reached. Button for the next action. WhatsApp-style message history with **Retry send** on failed messages. When complete, shows the video link with a copy button. Reloads when the tab becomes visible again. |
| Confirm sheet | Shows the exact message and the phone it goes to. Asks for the video link on the last step. **Simulate WhatsApp send failure** checkbox. **Send and update** submits. Escape or a backdrop click closes it, except while sending. Focus is trapped and returns to the opener. |
| `/notifications` Delivery log | Newest 100 messages. Filter by delivery status (chips with counts) and stage (select). Each row links to its booking. **Retry send** on failed rows. |

### States

| Screen | Loading | Empty | Error | 409 |
|---|---|---|---|---|
| `/` | 5 pulsing rows, `role="status"` | *No bookings match*, with **Clear filters** when a search or chip is active | *Couldn't load bookings* panel with **Try again** (never shown as an empty list) | n/a |
| Create modal | Button reads *Creating...* and is disabled | n/a | Server or network error shown under the form, `role="alert"`. Phone and amount fields get `aria-invalid`. | n/a |
| `/bookings/[id]` | Skeleton of header and both columns | Message panel: *No messages yet. Each stage update sends one here.* | *Couldn't load this booking* panel with **Try again**. Unknown id: *Booking not found* with **Back to bookings**. | Sheet closes, page refetches, warning toast *Already moved to {stage}. Refreshed.* If the refetch fails: *…but refreshing failed. Reload the page.* |
| Confirm sheet | Button reads *Sending…*, both buttons disabled | n/a | Bad link: inline *Enter a valid link starting with https://* and no request. Other errors: toast with the server message. | Handled by the detail page (above) |
| `/notifications` | 4 pulsing cards | *No notifications match* | *Couldn't load the delivery log* panel with **Try again** | Retry on a sent message: error toast with the server message |

Toasts use `role="alert"` for errors and warnings and `role="status"` for success. On the detail page they close after 5 seconds. They sit at the top on phones so they never cover the main button.

## Project structure

```text
.
├── .env.example                          MONGODB_URI template
├── .gitignore                            Ignores node_modules, .next, .env*.local, test output
├── .tours/
│   └── advance-flow.tour                 CodeTour: 13 steps from button to stored message
├── README.md                             This file
├── app/
│   ├── layout.tsx                        Header, nav, fonts, page frame
│   ├── globals.css                       Tailwind v4 import and design tokens (CSS variables)
│   ├── page.tsx                          `/`: reads q and status from the URL, renders the list
│   ├── bookings/[id]/page.tsx            `/bookings/[id]`: renders the detail client
│   ├── notifications/page.tsx            `/notifications`: delivery log with filters and retry
│   └── api/
│       ├── bookings/route.ts             GET list and search, POST create
│       ├── bookings/[id]/route.ts        GET one booking and its messages
│       ├── bookings/[id]/advance/route.ts POST move one stage forward
│       ├── notifications/route.ts        GET delivery log
│       └── notifications/[id]/retry/route.ts POST resend a failed message
├── components/
│   ├── BookingsListClient.tsx            Search, stage chips, table and cards, create button
│   ├── BookingDetailClient.tsx           Detail page: stepper, advance, 409 refresh, retry
│   ├── ConfirmAdvanceSheet.tsx           Message preview, video link, failure toggle
│   ├── CreateBookingModal.tsx            New booking form
│   ├── WhatsAppChatPanel.tsx             Message history bubbles with Retry
│   ├── StageBadge.tsx                    Coloured stage pill
│   ├── CopyButton.tsx                    Copy text to clipboard
│   ├── Toast.tsx                         Status and alert toast
│   ├── LoadErrorPanel.tsx                "Couldn't load" panel with Try again
│   ├── NavLink.tsx                       Header link with aria-current
│   └── useDialogFocus.ts                 Focus trap, Escape to close, focus restore
├── lib/
│   ├── workflow.ts                       Stages, templates, render, validators, IST format (no DB)
│   ├── bookings.ts                       Service: create, advance, retry, list, detail, log
│   ├── models.ts                         Booking, Notification, Counter schemas and indexes
│   ├── db.ts                             Cached Mongoose connection
│   ├── whatsapp.ts                       Mock WhatsApp sender
│   ├── api.ts                            Error shape, JSON body parsing, enum query params
│   ├── types.ts                          JSON shapes the browser receives
│   ├── workflow.test.ts                  Unit tests for lib/workflow.ts
│   ├── bookings.test.ts                  Service tests on in-memory MongoDB
│   └── api.test.ts                       Route handler tests on in-memory MongoDB
├── e2e/
│   ├── server.mjs                        In-memory MongoDB + `next build` + `next start` for Playwright
│   ├── helpers.ts                        Create, advance and open bookings in tests
│   ├── stages.spec.ts                    Create in the UI, move through all four stages
│   ├── double-advance.spec.ts            Two tabs advance at once
│   ├── bad-video-link.spec.ts            Bad links blocked in the UI and rejected by the API
│   └── search-filter.spec.ts             Search, chips, URL state, 64-character cap
├── scripts/
│   └── seed.ts                           Wipes and seeds 15 bookings across all stages
├── docs/
│   ├── adr/                              9 decision records, an index and a template
│   ├── design/DIRECTION.md               UI design direction
│   ├── screenshots/booking-detail.png    Main screenshot at the top of this file (seed booking AS-1053)
│   ├── screenshots/bookings-list-desktop.png        Bookings list at 1440×900
│   ├── screenshots/booking-detail-chat-desktop.png  Booking detail with chat panel at 1440×900
│   ├── screenshots/bookings-list-mobile.png         Bookings list at 390×844
│   └── tdd/bookings-service.tdd.md       Red-green record for the service tests
├── eslint.config.mjs                     ESLint (Next.js core-web-vitals + TypeScript)
├── next.config.ts                        Security headers on every route
├── playwright.config.ts                  Desktop Chrome and Pixel 7 projects, web server
├── postcss.config.mjs                    Tailwind v4 PostCSS plugin
├── tsconfig.json                         TypeScript config, `@/` path alias
├── package.json                          Scripts and dependencies
└── package-lock.json                     Locked dependency versions
```

### Not in git

These are created locally and excluded by `.gitignore`. Do not commit them.

| Path | What it is | Made by |
|---|---|---|
| `.env.local` | Your `MONGODB_URI` (a secret) | `cp .env.example .env.local` |
| `node_modules/` | Installed packages | `npm install` |
| `.next/` | Build and dev-server output | `npm run dev`, `next build` |
| `next-env.d.ts` | Next.js type stub | `next dev` / `next build` |
| `tsconfig.tsbuildinfo` | TypeScript incremental cache | `npx tsc` |
| `test-results/`, `playwright-report/` | E2E traces, failure screenshots and HTML report | `npm run test:e2e` |

## Testing

| Command | What runs |
|---|---|
| `npm test` | `tsx --test lib/*.test.ts`: 43 tests in 16 suites, Node's built-in test runner |
| `npm run test:coverage` | Same, with coverage for `lib/`. Last run: 97.68% lines, 87.64% branches, 83.58% functions. |
| `npm run test:e2e` | `playwright test`: 7 desktop tests + `stages.spec.ts` again on a Pixel 7 = 8 runs |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |

The service and API tests start one `MongoMemoryServer` per file. The e2e web server (`e2e/server.mjs`) starts its own in-memory MongoDB, runs `next build` and serves with `next start` on port 3200. None of them touch the database in `.env.local`.

### Unit and service tests

| File | Covers |
|---|---|
| `lib/workflow.test.ts` | One step at a time, nothing past the last stage, unknown stages. All four templates render. Missing or blank placeholders throw. `isHttpsUrl` rejects `http:`, credentials and junk. `+91` phone check. IST formatting across midnight. Regex escaping. `?status=` normalising. |
| `lib/bookings.test.ts` | IDs start at `AS-1041`, continue from the seed, stay unique under 10 parallel calls. Create stores the booking and sends one confirmation. Invalid phone, amount, date and over-long text write nothing. Duplicate `bookingId` rejected. Advance moves one stage, records history and sends one message. Stale `expectedStatus` → 409 with current status. **Two parallel advances → one wins, one message.** Video link required, trimmed, at most 2048. 404 and 422 cases. Failed send still moves the stage. Record save failure → success with `notification: null`. Retry updates in place and bumps `attempts`, refuses a sent message. Search across four fields with literal regex characters, status filter with counts, date sort. Detail and log queries with filters and counts. |
| `lib/api.test.ts` | Calls each route handler directly. 201 with `Location`. 400 for bad JSON and non-objects. 422 for invalid fields with nothing written. Status and stage query checks. Search length cap. 404 for unknown and malformed ids. Advance validates the body first, then 200, then 409 with `currentStatus` inside `error`. Retry 404 and 409. |

### E2E tests

| File | Covers |
|---|---|
| `e2e/stages.spec.ts` | Create a booking in the modal, then move it through all four stages in the UI. One message per stage. Runs on desktop and Pixel 7. |
| `e2e/double-advance.spec.ts` | Two browser contexts click **Send and update** at the same time. One gets 200, the other 409 and the *Already moved* toast. Exactly one message. |
| `e2e/bad-video-link.spec.ts` | The sheet blocks bad links with no request sent. The API rejects the same links with 422 and the booking does not change. |
| `e2e/search-filter.spec.ts` | Search by name, phone and booking ID. Chips filter by stage. The URL keeps both after reload. Regex characters are literal. Empty result offers **Clear filters**. Search is capped at 64 characters. |

## Requirements coverage

| Brief | Implemented in | Checked by |
|---|---|---|
| Build a simple workflow system that progresses through Booking Confirmed → Puja Started → Puja Completed → Video Available. | `STAGES` and `next()` in `lib/workflow.ts`; `advance()` in `lib/bookings.ts` moves one stage at a time with a conditional update | `workflow.test.ts`, `bookings.test.ts`, `e2e/stages.spec.ts` |
| Provide an admin interface to move a booking through the workflow. | `/bookings/[id]` (`BookingDetailClient.tsx`, `ConfirmAdvanceSheet.tsx`) calling `POST /api/bookings/:id/advance`; the list at `/` (`BookingsListClient.tsx`) links to each booking | `e2e/stages.spec.ts`, `e2e/double-advance.spec.ts` |
| Generate notification messages automatically when the status changes. | `advance()` renders the next stage's template and calls `deliverNotification()` on every move; `createBooking()` does the same for Booking Confirmed | `bookings.test.ts` (`moves one stage, records history, and sends the stage notification`), `e2e/stages.spec.ts` |
| Use templates with dynamic devotee name, Puja name and booking ID. | `TEMPLATES` in `lib/workflow.ts`: all four contain `{{devoteeName}}`, `{{pujaName}}` and `{{bookingId}}`, filled by `buildTemplateVars()` and `render()` | `workflow.test.ts` (`renders every stage template with real values`, `throws on missing or blank placeholder values`) |
| Save and display notification history in a database. | `notifications` collection (`lib/models.ts`) written by `deliverNotification()`; shown per booking by `WhatsAppChatPanel.tsx` and across bookings at `/notifications` | `bookings.test.ts` (`getBookingDetail and listNotifications`) |
| Mock WhatsApp notifications; a real messaging API is not required. | `send()` in `lib/whatsapp.ts` returns a `mock_wamid_…` id or a simulated failure; nothing leaves the machine | `bookings.test.ts` (sent and simulated-failure paths) |

Beyond the brief: creating bookings, search and stage filters, failed-send retry, and the double-click guard (see [Workflow rules](#workflow-rules)).

## Decisions and trade-offs

Longer write-ups with rejected options are in [docs/adr/](docs/adr/README.md).

| Decision | Why | Cost |
|---|---|---|
| `POST /advance` with `expectedStatus`, not "set status" ([ADR 0001](docs/adr/0001-advance-not-set-status.md)) | A client cannot ask for a skip or a move back | No admin undo. A wrong click needs a manual DB fix. |
| Conditional update + unique index + atomic counter ([ADR 0002](docs/adr/0002-optimistic-concurrency-and-unique-index.md)) | Atomic in one document. No locks, no transactions, works on a standalone `mongod`. | The loser of a race sees a 409 and a refresh, not a merge |
| Render the message before moving the stage ([ADR 0003](docs/adr/0003-render-before-write.md)) | A broken template or empty field cannot move a booking silently | One extra read before the write |
| Store the rendered text ([ADR 0004](docs/adr/0004-store-rendered-message.md)) | History shows exactly what the devotee got | Message text is duplicated per booking |
| A failed send keeps the stage, with in-place Retry ([ADR 0005](docs/adr/0005-failed-sends-keep-the-stage.md)) | The stage records what happened at the temple | An admin must notice and retry |
| One error JSON shape ([ADR 0006](docs/adr/0006-single-api-error-shape.md)) | Clients branch on `code`, not on message text | Every route must go through `apiError()` |
| Stage moved but record failed → 200 with `notification: null` ([ADR 0007](docs/adr/0007-no-false-failure-after-stage-move.md)) | Never report failure for a change that happened | That message has no row, so it cannot be retried |
| Claim a retry before sending ([ADR 0008](docs/adr/0008-claim-before-retry.md)) | Two retry clicks cannot send twice | A crash after the claim leaves `attempts` one higher than real sends |
| Real in-memory MongoDB in tests; e2e on a production build ([ADR 0009](docs/adr/0009-test-strategy.md)) | Races and unique indexes are tested for real, not mocked | First run downloads a `mongod` binary. `npm run test:e2e` runs a full build. |
| Rules in a DB-free `lib/workflow.ts` shared by server and browser | The preview is the exact text that will be sent | The client bundle includes the templates |
| Send inline in the request | Simple, and the admin sees the result at once | A slow provider makes the request slow |
| Client components that fetch the API | One data path for UI, tests and other clients | A loading skeleton on every page load |
| Next.js route handlers and Mongoose in one app | One process to run, one deploy | API and UI scale together |
| Case-insensitive regex search over four fields | Substring match on IDs and phones with no extra setup | Scans the collection. Fine for one temple's volume, not for large data. |
| `AS-####` IDs from a `counters` document | Short IDs that staff can read out on a call | One more collection and one more write per create |

## Known gaps and next steps

| Gap | Risk today | Next step |
|---|---|---|
| Stage change and message insert are two writes, not one transaction | A crash between them moves the stage with no message record and no retry | Write an outbox record in the same transaction as the stage change (needs a replica set). A worker sends from the outbox. |
| Mock WhatsApp only | No real delivery | Replace `send()` in `lib/whatsapp.ts` with the WhatsApp Cloud API. Use one approved utility template per stage: business-initiated messages outside the 24-hour window must use approved templates. Add a signed webhook that updates delivery status by `providerMessageId` (already indexed). |
| No authentication or roles | Anyone who can reach the app can read devotee data and change bookings | Add admin login and role checks. Add CSRF protection and rate limits at the same time. |
| Sending runs inside the HTTP request, retry is manual | Provider slowness reaches the admin. Failed sends wait for a human. | A job queue (for example BullMQ or SQS) with exponential backoff and automatic retry |
| `simulateFailure` is accepted in every environment | Anyone can create failed messages | Accept it only when `NODE_ENV !== 'production'` |
| Bookings list has no pagination. The log shows the newest 100 only. | Slow list as data grows. Older messages are not visible. | Cursor pagination on both |
| No index on `pujaDate` or the search fields | List queries scan the collection | Add `{ pujaDate: 1 }`. Use a text or Atlas Search index for search. |
| E2E runs in Chromium only | Firefox and Safari are untested | Add Playwright `firefox` and `webkit` projects |

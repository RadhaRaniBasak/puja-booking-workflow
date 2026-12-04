# ADR-0007: Report success when the stage moved but the message record failed

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
Moving the stage and inserting the notification are two writes (see Known Gaps). If the insert throws after the stage moved, a 500 told the admin "failed" although the booking had changed, and on create it invited a duplicate booking.

## Decision
`deliverNotification` logs the insert failure and returns `null`. `advance` returns 200 with `notification: null`, and the UI says "Moved to X, but the WhatsApp message could not be recorded." `createBooking` returns the booking.

## Alternatives Considered
### Return 500
- **Why not**: reports a false failure and causes duplicates on retry.
### Multi-document transaction
- **Pros**: removes the gap entirely.
- **Why not (for now)**: needs a replica set; recorded as the production path.

## Consequences
### Positive
- The admin always sees the real state.
### Negative
- With no notification row there is nothing to retry; the gap is logged server-side.

# ADR-0002: Optimistic concurrency, a unique message index and an atomic counter

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
Several admins (or tabs) can act on the same booking. Two simultaneous advances must not both succeed or send two messages. Human-readable IDs (`AS-1041`) must never repeat.

## Decision
The client sends `expectedStatus`; the server does one `findOneAndUpdate({ _id, status: expectedStatus })`. No match returns 409 with `currentStatus`, and the UI refreshes. A unique index on `notifications { booking, stage }` is the database-level backstop against duplicate stage messages. IDs come from an atomic counter (`findByIdAndUpdate` pipeline upsert).

## Alternatives Considered
### Read-check-write in application code
- **Why not**: two requests can both read the old status before either writes.
### Pessimistic locks / transactions per advance
- **Pros**: strongest isolation.
- **Cons**: needs a replica set and adds latency for a rare conflict.
- **Why not**: a conditional write gives the same guarantee for a single document.
### Count documents to build the next ID
- **Why not**: racy; two creates get the same number.

## Consequences
### Positive
- Proven by tests: two concurrent advances give exactly one 200 and one 409, and one message (`lib/bookings.test.ts`, `e2e/double-advance.spec.ts`).
### Negative
- The losing admin must re-read; the UI does this automatically.

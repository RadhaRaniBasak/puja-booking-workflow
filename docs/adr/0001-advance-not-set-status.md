# ADR-0001: "Advance" endpoint instead of "set status"

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
Bookings move through four fixed stages, and every move must send exactly one WhatsApp message. If clients could set any status, a bug or a stale tab could skip a stage (no "Puja Started" message) or roll one back.

## Decision
The only write is `POST /api/bookings/:id/advance`, which moves one stage forward. The legal order lives in a pure, DB-free module (`lib/workflow.ts`: `STAGES`, `next()`) that the server and the confirm sheet both import.

## Alternatives Considered
### PATCH /bookings/:id { status }
- **Pros**: conventional REST, flexible for corrections.
- **Cons**: every client must re-implement transition rules; skips and rollbacks become possible.
- **Why not**: the workflow is linear and each step has a side effect (a message), so the API should only express legal moves.

## Consequences
### Positive
- Illegal transitions can't be requested; past the last stage returns 422.
- The UI preview and the server render use the same template code.
### Negative
- Correcting a mistaken advance needs a new, explicit admin action (not built).

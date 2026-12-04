# ADR-0005: A failed WhatsApp send does not roll back the stage

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
The stage reflects what physically happened at the temple. WhatsApp delivery can fail for reasons unrelated to the puja (provider timeout, rate limit).

## Decision
The stage update stands. The message is stored as `FAILED` with the provider error, shown in the chat with **Retry send**, and listed in the notifications log. `POST /api/notifications/:id/retry` resends in place and increments `attempts`.

## Alternatives Considered
### Roll the stage back on send failure
- **Why not**: the record would contradict reality ("the puja has started" but the system says it hasn't).
### Retry automatically in the request
- **Why not**: slows the admin's action and still needs a manual path when retries are exhausted.

## Consequences
### Positive
- Booking state stays truthful; failures are visible and recoverable.
### Negative
- An admin must notice and press Retry (a background job would automate this; see Known Gaps).

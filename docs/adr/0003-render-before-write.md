# ADR-0003: Render the message before moving the stage

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
A missing template variable (e.g. no video link) would otherwise move the booking and then fail to produce a message, leaving the devotee uninformed with no visible error.

## Decision
`render()` throws when any `{{placeholder}}` is missing or empty, and `advance()` calls it before the conditional write. A render failure returns 422 and changes nothing.

## Alternatives Considered
### Render after the write, log failures
- **Why not**: the stage would move silently without a message.

## Consequences
### Positive
- A broken template can never advance a booking.
### Negative
- Template changes must keep every variable available at every stage (covered by `lib/workflow.test.ts`).

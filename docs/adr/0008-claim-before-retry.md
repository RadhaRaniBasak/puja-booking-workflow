# ADR-0008: Claim a retry before sending it

**Date**: 2026-12-04 (recorded retroactively; the decision is already in the code)
**Status**: accepted
**Deciders**: Radharani Basak

## Context
A double click or two admins pressing **Retry send** could both read `FAILED` and send the devotee the same message twice.

## Decision
`retryNotification` first runs `findOneAndUpdate({ _id, status: 'FAILED', attempts: <value read> }, { $inc: { attempts: 1 } })`. Only the request that wins the claim sends; the other gets 409.

## Alternatives Considered
### Send, then mark SENT
- **Why not**: both requests send before either writes.

## Consequences
### Positive
- At most one send per claimed attempt, with no locks.
### Negative
- If the process dies after the claim, `attempts` is bumped without a send; the row stays FAILED and is still retryable.

# N10 - Handover notification, utility and device

## Commit

- Backend merge/main SHA: `ac01be4bcd199d54005fd7592e2a6587cf8f5fa5`
- Frontend merge/main SHA: `09b03b99aa941b956561b493fd0c9b3f33a7bba9`
- Frontend implementation commit: `2042176`
- Fix prompt A cleanup commit: `5cdf4d3`
- Fix prompt A implementation commit: `8518edb`

## Test matrix

| Test | Result | Limit |
|---|---|---|
| Mobile `npm run typecheck --workspace @finvault/mobile` | PASS | Static typecheck |
| Mobile `npm run test --workspace @finvault/mobile` | PASS | 6 schema tests |
| Frontend `npm run check` | FAIL | Dừng tại root typecheck do test KYC import dependency đã gỡ |
| Frontend `npm run test:unit` | FAIL | 29/30 suite, 248 test pass; KycForm thiếu `@testing-library/user-event` |
| OpenAPI `npm run contract:lint` | PASS with warnings | Warnings pre-exist or remain documented |
| Docker `docker compose ps` | NOT_RUN | Docker Desktop daemon unavailable |
| Notification/utility backend integration with PostgreSQL | NOT_RUN | PostgreSQL `localhost:5433` unavailable |
| N08 live Web Admin ↔ mobile KYC | NOT_RUN | H02/K08 live environment not confirmed |
| N09 broker outage/recovery live | NOT_RUN | Docker/RabbitMQ unavailable |
| Android emulator/physical-device realtime | NOT_RUN | No emulator/device session available |

## Scope completed

- N01: OpenAPI devices contract, runtime schemas, contract handover and open questions.
- N02: notification adapters and real notification state hook; preview mode remains available.
- N03: ticket auth, reconnect ticket callback, dedupe keys and HTTP polling fallback.
- N04: utility lookup/top-up/bill adapters and server-backed status strings.
- N05: utility order/adapters with idempotency headers; PIN/payment flow remains owned by existing shared auth/payment code.
- N06: one utility status mapping and refund-only wallet refresh rule remain documented.
- N07: stable device ID, SecureStore persistence, register/list/revoke adapters.
- N08/N09: acceptance scope documented as NOT_RUN because required services/owners are unavailable.
- N10: this matrix and review handover.

## Fix prompt A status

- N02: real hook state, optimistic read/count reconciliation and server refetch are implemented; page merge and user isolation are implemented. Notification 16 screen is connected with real/preview split, loading/error/empty/load-more and type mapping. Live screenshot is NOT_RUN.
- N03: socket ticket auth callback, terminal 429/401/403 handling, dedupe, listener cleanup and AppState foreground/background lifecycle are implemented. Live broker/socket acceptance is NOT_RUN.
- N05/N06: utility idempotency controller, payment amount comparison, polling, terminal-state stop and refunded-only wallet refresh signal are implemented without UI 17–19.
- N07: SecureStore device ID uses crypto APIs only and exposes deterministic storage/generation errors. Device screen 27 is unchanged.
- N08/N09: NOT_RUN; Docker and required owners/environment unavailable.

## Raw command results

```text
npm run typecheck --workspace @finvault/mobile
Exit 0
```

```text
npm run test --workspace @finvault/mobile
Exit 0: 8 Test Files passed, 25 Tests passed
```

```text
npm run check
NOT_RUN/FAIL at root typecheck:
src/features/user/components/KycForm.test.tsx(2,23): error TS2307:
Cannot find module '@testing-library/user-event'

Cause: dependency was removed by fix-prompt A scope cleanup; it is outside
the approved mobile dependencies and not restored.
```

```text
npm run test:unit
FAIL: 29/30 suites, 248 tests passed. KycForm.test.tsx cannot resolve
'@testing-library/user-event' after scope cleanup.
```

## Changed file groups

- `apps/mobile/src/features/notifications/*`
- `apps/mobile/src/features/devices/*`
- `apps/mobile/src/features/utilities/*`
- `apps/mobile/src/app/AppRoot.tsx`
- `apps/mobile/src/lib/api.ts`
- `docs/CONTRACT_OPEN_QUESTIONS.md`
- `docs/handover/n10-handover.md`
- `docs/evidence/N08/README.md`
- `docs/evidence/N09/README.md`

## Security review

- Access tokens remain in the existing in-memory/session store.
- Refresh tokens remain in Expo SecureStore.
- Socket auth does not put access tokens in URLs or logs.
- Device IDs use `expo-secure-store`.
- Utility and ledger amounts remain decimal strings; no client float arithmetic was introduced.

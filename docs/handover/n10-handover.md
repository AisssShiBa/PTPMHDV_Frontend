# N10 - Handover notification, utility and device

## Commit

- Backend merge/main SHA: `ac01be4bcd199d54005fd7592e2a6587cf8f5fa5`
- Frontend merge/main SHA: `09b03b99aa941b956561b493fd0c9b3f33a7bba9`
- Frontend implementation commit: `2042176`

## Test matrix

| Test | Result | Limit |
|---|---|---|
| Mobile `npm run typecheck --workspace @finvault/mobile` | PASS | Static typecheck |
| Mobile `npm run test --workspace @finvault/mobile` | PASS | 6 schema tests |
| Frontend `npm run check` | PASS | Includes lint, thin-page check, typecheck, Node tests and build |
| Frontend `npm run test:unit` | PASS | 262/262 tests |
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

## Security review

- Access tokens remain in the existing in-memory/session store.
- Refresh tokens remain in Expo SecureStore.
- Socket auth does not put access tokens in URLs or logs.
- Device IDs use `expo-secure-store`.
- Utility and ledger amounts remain decimal strings; no client float arithmetic was introduced.

# N10 - Handover notification, utility and device

## Commit

### Round 5

- Frontend N05: `079de48` fix(mobile): refresh wallet after utility payment succeeds [N05]
- Frontend N04: `7fed6f7` fix(mobile): show phone validation message [N04]
- Frontend `origin/main` after merge: `e64d420`
- Backend main evidence run: `bba3c92`; confirmed `76ab0a1` ancestor

- Frontend merge/main HEAD sau merge: `727083d`
- Frontend evidence commits: `29994d8`, `9cfb75a`
- Backend Gateway N03 commit: `d2a99a0`
- Backend N08 script commit: `5fbdaa0`
- Backend main baseline for N08 PASS-API: `520cd01f78977db88a56ef07a7898d1577ddbf5b`
- Backend branch with historical pre-fix N08 evidence: `5fbdaa0`
- Frontend merge/main SHA: `09b03b99aa941b956561b493fd0c9b3f33a7bba9`
- Frontend implementation commit: `2042176`
- Fix prompt A cleanup commit: `5cdf4d3`
- Fix prompt A implementation commit: `8518edb`

## Test matrix

| Test | Result | Limit |
|---|---|---|
| Mobile `npm run typecheck --workspace @finvault/mobile` | FAIL | Hữu: `WalletHistory.tsx:276` dùng `ArrowDownLeft` chưa import sau merge main |
| Mobile focused tests | PASS | 13 files / 52 tests |
| Frontend `npm run check` | PASS | 0 lint errors, 16 warnings; 21 page files checked; build passed |
| Frontend `npm run test:unit` | PASS | 30 suites / 262 tests |
| OpenAPI `npm run contract:lint` | PASS with warnings | Contract valid; 203 warnings |
| Gateway `npx tsc --noEmit` | PASS | Static typecheck |
| Gateway `npm test` | PASS | 51 tests; run with ephemeral test-only `ACCESS_TOKEN_SECRET` |
| Notification + Utilities backend tests on Docker DB/RabbitMQ | PASS | 103/103 + 42/42 tests |
| N08 live Admin ↔ mobile KYC API | PASS-API on Backend main `520cd01` | Main includes persisted Wallet KYC-tier fix; the `5fbdaa0` failure is historical pre-fix evidence |
| N09 broker outage/recovery live | PASS | K=2, M=2; 4 events, 8 notifications, no duplicates; 31.55 s recovery |
| Android emulator/physical-device realtime | NOT_RUN | Round 3 `adb devices -l` returned no attached devices |

## Week 5 Round 3 API/socket retest

- T24 PASS-API/SOCKET: fresh-ticket reconnect succeeded; reusing the ticket
  returned `INVALID_GATEWAY_TOKEN`; A/B notification events stayed in their
  respective Socket.IO user rooms.
- T25 PASS-API: synthetic 10,000 VND topup confirmed; Payment amount matched
  order amount, `discountAmount` was recorded separately, and same-key replay
  returned the same order.
- T26 PASS-API: `CUST22` returned `504 PROVIDER_TIMEOUT`; provider rejection
  traversed `REFUND_REQUESTED` to `REFUNDED`, restoring the synthetic wallet.
- T27 PARTIAL: Prisma Client generation removed the enum mismatch. Manual API
  checks passed using canonical `adjust-anomaly-1`; `a8-scenario.mjs` still
  exits non-zero because its generated `k20-a8-adj-<uuid>` reference violates
  the endpoint requirement `adjust-anomaly-<id>`.
- T29 PASS-API/SOCKET: revoking a device with an open socket returned 200 and
  disconnected it; the revoked device could not obtain a new ticket.
- Expo Go UI flows T17/T18/T24/T25/T26/T29 are NOT_RUN for Round 3:
  `adb devices -l` showed `List of devices attached` and no device. Round 2
  screenshots remain historical, not Round 3 evidence.

## Scope completed

### Round 5 status

- N04: phone validation added under the live phone field; invalid `123456789` shows Vietnamese guidance and valid `0901234567`/`+849...` does not.
- N05/N06: utility polling now syncs once at the first `PAID` or `SUCCESS`; `PAID`→`SUCCESS` is deduplicated by `orderId`; `REFUNDED` remains deduplicated; non-debit/refund states do not sync.
- T18: PASS-API and PASS-EXPO_GO on Backend `bba3c92`/`origin/main`. Before approval tier 0/500k/2m; after approval/refresh/relogin tier 1/20m/100m.
- T25: PASS-EXPO_GO for invalid phone message, 10k confirmation, success result and immediate Wallet refresh. An accidental 200k hold from an earlier exploratory tap remains on the synthetic account; clean 1.250m→1.240m retest is recommended on a fresh account.
- No Backend source was changed in Round 5.

- N01: OpenAPI devices contract, runtime schemas, contract handover and open questions.
- N02: notification adapters and real notification state hook; preview mode remains available.
- N03: ticket auth, reconnect ticket callback, dedupe keys and HTTP polling fallback.
- N04: utility lookup/top-up/bill adapters and server-backed status strings.
- N05: utility order/adapters with idempotency headers; indeterminate confirm reconciles Payment and order without a second confirm; PIN/payment core remains owned by shared auth/payment code.
- N06: one utility status mapping and refund-only wallet refresh rule remain documented.
- N07: stable device ID, SecureStore persistence, register/list/revoke adapters.
- N08: PASS-API on Backend main `520cd01` after the persisted Wallet KYC-tier fix. The FAIL in `n08-live.json` is the historical pre-fix run on `5fbdaa0`; emulator UI remains NOT_RUN.
- N09: live broker outage/recovery and same-event replay acceptance PASS.
- N10: this matrix and review handover.

## Fix prompt A status

- N02: real hook state, optimistic read/count reconciliation and server refetch are implemented; page merge and user isolation are implemented. Notification 16 screen is connected with real/preview split, loading/error/empty/load-more and type mapping. Live screenshot is NOT_RUN.
- N03: socket ticket auth callback, terminal 429/401/403 handling, dedupe, listener cleanup and AppState foreground/background lifecycle are implemented. Ticket-authenticated Socket.IO was exercised in N08/N09; physical mobile runtime is NOT_RUN.
- N05/N06: utility idempotency controller, payment amount comparison, polling, terminal-state stop and refunded-only wallet refresh signal are implemented without UI 17–19.
- N07: SecureStore device ID uses crypto APIs only and exposes deterministic storage/generation errors. Device screen 27 is unchanged.
- N08: PASS-API on Backend main `520cd01`; the earlier tier/limit mismatch is pre-fix history. Mobile KYC bridge/UI screenshots remain NOT_RUN.
- N09: PASS on isolated Docker stack; no emulator or throughput benchmark.

## Raw command results

```text
npm run typecheck --workspace @finvault/mobile
Exit 0
```

```text
npm run test --workspace @finvault/mobile
Exit 0: 13 Test Files passed, 52 Tests passed
```

```text
npm run check
Exit 0: lint 0 errors / 16 warnings; page scan 21 files with 0 import errors;
typecheck and production build passed.
```

```text
npm run test:unit
PASS: 30 suites / 262 tests.
```

```text
Notification backend integration on isolated Docker PostgreSQL/RabbitMQ: 103/103 PASS.
Utilities backend tests on isolated Docker PostgreSQL/RabbitMQ: 42/42 PASS.
Gateway: npx tsc --noEmit PASS; npm test PASS (41 + 6 + 4 tests).
```

```text
Historical pre-fix N08 Docker run on Backend `5fbdaa0`: KYC
submit/approve/reject/resubmit, Admin list, notifications API and
ticket-authenticated Socket.IO passed. Wallet DB tier: 0 -> 1 with unchanged
balance/heldBalance/ledger count; Wallet API still returned tier 0 and unchanged
daily limit. That run was FAIL before the fix. Backend main `520cd01` includes
the persisted Wallet-tier fix; current N08 status is PASS-API, not an emulator
UI verdict.

N09 Docker: K=2 baseline, M=2 while RabbitMQ was stopped; all 4 outbox events
recovered in 31,550 ms; 8 notification rows, 4 distinct events, 4 inbox rows,
0 duplicate event/user pairs, 0 missing events. Same event replayed twice was
deduplicated. PASS; isolated project and volumes cleaned.
```

## Changed file groups

- `apps/mobile/src/features/notifications/*`
- `apps/mobile/src/features/devices/*`
- `apps/mobile/src/features/utilities/*`
- `gateway/src/app.ts`, `gateway/src/server.ts` (explicit Socket.IO upgrade proxy registration)
- `tests/acceptance/n-live-support.mjs`, `n08-kyc-two-way.mjs`, `n09-broker-outage.mjs`
- `tests/acceptance/README.md`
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
- Acceptance runs use synthetic accounts/documents, isolated credentials/ports/volumes and clean up their own Compose projects; no credentials were written to evidence.
- Gateway `npm ci` reported 8 existing dependency audit advisories (3 moderate, 4 high, 1 critical); no package versions or manifests were changed as part of this work.

## N01–N10 đợt B — tiện ích và thiết bị

### Commit đợt B

- Mobile implementation: `64d4117a01d1e97dc138a174abf0907836f25385` (`feat(mobile): connect live utility and device screens [N04-N07]`).
- Tài liệu, OpenAPI đề xuất và NOT_RUN evidence được commit riêng sau phần triển khai.

### Trạng thái màn mobile

- **N04/N05 — Nạp điện thoại và hóa đơn:** đã nối các API hiện có, lấy chiết khấu từ `order.discountAmount`, lấy số tiền xác nhận/PIN từ `Payment`, giữ cùng Idempotency-Key khi thử lại cùng ý định, khóa gửi trùng và giữ preview/fixture.
- **N06 — Kết quả tiện ích:** màn nhận `orderId`, đọc order/Payment, poll nhanh rồi chậm và dừng ở `SUCCESS`, `FAILED`, `REFUNDED`, `REFUND_FAILED`. `PROVIDER_PENDING` được ghi “Đang xử lý nhà cung cấp”; chỉ đồng bộ ví khi server xác nhận `REFUNDED`. Trạng thái lạ hiển thị an toàn.
- **N07 — Thiết bị:** màn thật có skeleton/lỗi/rỗng/danh sách, refresh, tự đăng ký device ID hiện tại nếu chưa có trong danh sách, nhóm hiện tại/khác, xác nhận thu hồi và rollback UI khi API lỗi. Thiết bị khớp SecureStore hiển thị nhãn "Thiết bị này" và `canRevokeDevice(true) === false`; dòng khác mới có nút thu hồi. Không hiển thị push token/OS version/IP/location; không có “Đăng xuất tất cả”.
- **Preview:** `EXPO_PUBLIC_START_MODE=preview` và fixture của màn tiện ích vẫn giữ. Các mệnh giá/provider còn thiếu contract được gắn nhãn tạm; lưới nhà mạng không hiển thị.
- **PIN/auth:** dùng bridge gọi `api.pin.verify` và `api.payments.confirm` hiện có; không sửa logic đăng nhập, lưu token hoặc logic PIN cốt lõi.
- **Nguồn thiết kế:** không tìm thấy `stitch/20.png`, `stitch/16.png`, `stitch/30.png` trong các vị trí đã kiểm. Theo xác nhận của Đạt, dùng khung mobile hiện có; không tuyên bố đã đối chiếu pixel-perfect.

### Bảng ghép route cho Đạt

| Component / import | Tham số, props | Hook / API | Điều kiện hiển thị |
|---|---|---|---|
| `DevicesScreen` — `apps/mobile/src/features/devices/DevicesScreen.tsx`; được bọc bởi `DevicesPage` trong `apps/mobile/src/app/MobileNavigator.tsx` | Không có route param; nhận `ScaffoldNavigation` (navigator hiện truyền `onBack`). | `getOrCreateDeviceId`, `listDevices`, `registerDevice`, `revokeDevice`; `getDevicePlatform(Platform.OS)`. | Chỉ mở từ mục Tài khoản → Thiết bị đã đăng nhập trong authenticated `MobileNavigator`; `userId`/session được truyền từ `AppRoot`. |
| `UtilitiesScreen` — export từ `apps/mobile/src/features/utilities/index.ts`; gọi trong `FeatureScreen` | `UtilitiesScreenProps`: `view: 'phone' | 'bill' | 'result'`, `origin?`, `ownerId?`, `orderId?`, `onOpenOrderResult?`, `onOpenHome?`, `onRetry?`, cùng `ScaffoldNavigation`. Route `FeatureRoute` thêm `feature: 'utilities'`. | Form thật: `useUtilityOrder(ownerId)`, `lookupBill`, `confirmUtilityPayment`; kết quả thật: `useUtilityOrder(ownerId)`, `GET /utilities/orders/{id}`, `GET /payments/{paymentId}`. | Có `ownerId` từ session thật: form hoặc kết quả live; kết quả cần `orderId`. Không có `ownerId`: dùng preview/fixture. Wallet tab mở trực tiếp `phone` hoặc `bill`; thanh toán thành công sau PIN đẩy route `result` với `orderId`. |
| `LiveUtilityResultScreen` — component nội bộ của `UtilitiesScreen` | Không export riêng; nhận `ownerId`, `orderId`, callbacks điều hướng từ `UtilitiesScreen`. | Cùng hook `useUtilityOrder`; chỉ `REFUNDED` gọi `syncWalletAfterOrder`. | `UtilitiesScreen` nhận `view='result'` và `ownerId`; thiếu `orderId` hiện lỗi rõ và không poll một endpoint giả. |

### Bảng 10 kịch bản hóa đơn — đã đối chiếu source

| # | Kịch bản Stitch | Backend / mã lỗi / trạng thái | Nội dung UI | Kết nối | Source Backend (`file:line`) |
|---|---|---|---|---|---|
| 1 | Cần trả | Lookup 200; sandbox trả `amount` dương cùng `provider`, `customerCode`, `customerName`, `period`. | Hiển thị dữ liệu lookup và đúng số tiền server trả. | Nối thật | `utilities-service/src/controllers/utilityController.ts:95-107`; `utilities-service/src/services/billService.ts:14-44` |
| 2 | Không nợ cước | Không có trạng thái no-debt; lookup thành công luôn trả amount dương. | Tình huống minh họa “Không có hóa đơn · Bản mẫu”; handler chỉ cập nhật state cục bộ, không gọi lookup. | Bản mẫu | `utilities-service/src/services/billService.ts:28-44` |
| 3 | Sai mã khách hàng | `400 INVALID_CUSTOMER_CODE` khi định dạng/đuôi không hợp lệ; sandbox đuôi `11` trả `422 BILL_NOT_FOUND`. | Hai mã có thông điệp tiếng Việt khác nhau; lỗi lookup có thể thử lại. | Nối thật | `utilities-service/src/validations/utility.validation.ts:35-60`; `utilities-service/src/services/billService.ts:14-30` |
| 4 | Lỗi đối tác EVN | Sandbox đuôi `22`: `504 PROVIDER_TIMEOUT`; outcome thanh toán không rõ: `502 UPSTREAM_UNAVAILABLE`. | Thông báo nhà cung cấp tạm thời không phản hồi; không báo thất bại chắc chắn cho outcome không rõ. | Nối thật | `utilities-service/src/services/billService.ts:31-33`; `utilities-service/src/services/orderService.ts:188-203` |
| 5 | Đã thanh toán | Lookup không trả trạng thái hóa đơn đã thanh toán. | Tình huống “Đã thanh toán · Bản mẫu”; không gọi API. | Bản mẫu | `utilities-service/src/services/billService.ts:14-44` |
| 6 | Thiếu số dư | Payment/Wallet có thể trả `INSUFFICIENT_BALANCE` hoặc `INSUFFICIENT_FUNDS`; lỗi checkout 4xx xác định được Utilities chuyển mã về client. | Hiển thị “Số dư ví không đủ”; `UPSTREAM_UNAVAILABLE` vẫn là trạng thái chưa rõ, không thử bằng key khác. | Nối thật theo mã backend trả | `utilities-service/src/services/paymentClient.ts:10-15,43-61`; `utilities-service/src/services/orderService.ts:188-203`; `wallet-service/src/utils/wallet.helpers.ts:39` |
| 7 | Vượt hạn mức ngày | Wallet phát `LIMIT_EXCEEDED` cho per-transaction/day/month; Payment checkout xác định lỗi được Utilities chuyển mã về client. | Hiển thị lỗi hạn mức bằng tiếng Việt; không tự tính số tiền/giới hạn phía client. | Nối thật theo mã backend trả | `wallet-service/src/services/limit.service.ts:106-188`; `utilities-service/src/services/paymentClient.ts:43-61`; `utilities-service/src/services/orderService.ts:188-203` |
| 8 | Thanh toán thành công | Order `SUCCESS` sau provider outcome `SUCCESS`. | Thành công; nút về trang chủ. | Nối thật | `utilities-service/src/services/fulfillmentService.ts:83-94` |
| 9 | Chờ đối soát | Backend không có trạng thái “đối soát”; gần nhất là `PROVIDER_PENDING` khi provider outcome timeout. | “Đang xử lý nhà cung cấp”; không báo thành công, tiếp tục poll. | Nối thật, nhãn khác thiết kế | `utilities-service/src/services/fulfillmentService.ts:96-107`; `utilities-service/README.md:21-27` |
| 10 | Thanh toán thất bại | Checkout bị Payment từ chối xác định → `FAILED`; provider fulfillment báo `FAILED` thì order vào `REFUND_REQUESTED`, rồi `REFUNDED` hoặc `REFUND_FAILED` (không chuyển thẳng sang `FAILED`). | `FAILED` hiển thị lý do đã làm sạch; các trạng thái hoàn tiền có nhãn riêng. Ví dụ provider từ chối đi theo nhánh hoàn tiền. | Nối thật | `utilities-service/src/services/orderService.ts:188-203`; `utilities-service/src/services/fulfillmentService.ts:32-57,96-100` |

### Kiểm tra đợt B và giới hạn bằng chứng

```text
npm run typecheck --workspace @finvault/mobile
> tsc --noEmit
Exit 0
```

```text
npm run test --workspace @finvault/mobile
Test Files  12 passed (12)
Tests       44 passed (44)
Exit 0
```

```text
npm run contract:lint
packages\api-contract\openapi.yaml: validated
Woohoo! Your API description is valid.
You have 203 warnings.
Exit 0
```

```text
npm run check
lint: 0 errors, 16 warnings
check:pages: quét 21 file; lỗi import 0; cảnh báo rà soát 0
typecheck: PASS
production build: PASS
```

`npm run test:unit`: 30 suites / 262 tests PASS. `npm run contract:lint`: contract
valid, 203 warnings, exit 0.

```text
Historical prior check:
adb devices -l
NOT_RUN: adb is not installed or not on PATH

Round 3 check:
adb devices -l
List of devices attached
```

ADB is available, but no emulator/device was attached. Không có phiên emulator/
thiết bị truy cập được để chụp luồng đăng nhập Round 3. Đã
ghi `NOT_RUN` riêng cho N04/N05/N06/N07 và N08 tại
`docs/evidence/N04|N05|N06|N07|N08/screens/NOT_RUN.md`; không dùng ảnh preview
làm bằng chứng. Bảng mã lỗi trên được kiểm bằng source Backend; không coi đây
là kiểm thử live Backend trong đợt B.

### File scope đợt B

- Mobile: `apps/mobile/src/app/AppRoot.tsx`, `apps/mobile/src/app/MobileNavigator.tsx`, `apps/mobile/src/app/navigation.ts`, `apps/mobile/src/features/devices/*`, `apps/mobile/src/features/utilities/*`.
- Contract/docs: `packages/api-contract/openapi.yaml`, `docs/CONTRACT_OPEN_QUESTIONS.md`, `docs/handover/n10-handover.md`, N04–N09 evidence.
- Backend: Gateway đăng ký WebSocket upgrade tường minh; thêm N08/N09 acceptance runners. Không sửa nghiệp vụ Auth/PIN/Wallet/KYC.

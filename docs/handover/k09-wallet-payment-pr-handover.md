# Bàn Giao PR & Nghiệm Thu Tuần 5 — Wallet & Payment (K01–K09)

- **Owner / Feature:** Khoa — Mobile `apps/mobile/src/features/{wallet,payment}` & Backend `services/{wallet-service,payment-service,merchant-service}`
- **Reviewer chính:** Đạt (phối hợp Hữu `H06`/`H09`, Nguyên `N06`)
- **Contracts:** `C01`, `C02`, `C05`, `C06`, `C07`, `C08`, `C09`, `C12` | **Tests:** `T10–T16`, `T20`, `T24`, `T27`
- **Thời điểm fetch & đối chiếu `origin/main`:** `2026-12-01 23:24:20 +07:00`

---

## 1. Thông tin PR, Commit SHAs & Kiểm toán Ranh giới (`origin/main...HEAD`)

### Frontend (`d:\PTPMHDV_Frontend` — nhánh `feature/dev-paymentwallet`)
- **SHA `origin/main` đã đối chiếu:** `0919c16` (đã gồm PR #28, PR #29 và PR #30 `309a858` của Hữu `H01–H10`).
- **Chuỗi Commit SHAs của Khoa:**
  - `595aa28` — `feat(mobile): tích hợp API ví và hạn mức chi tiêu cho màn hình ví (K02)`
  - `57e915d` — `fix(mobile): resolve conflicts with origin/main and D02`
  - `ca1b5bc` — `feat(mobile): nối API lịch sử sổ cái và chi tiết giao dịch trên ví (K03)`
  - `0bb0a0d` — `feat(mobile): nối API tra cứu người nhận và báo giá chuyển tiền P2P (K04)`
  - `d1aae1b` — `feat(mobile): hoàn tất luồng P2P checkout, nối PIN dùng chung, confirm và biên lai thật (K05)`
  - `3f719b7` — `feat(mobile): thống nhất tín hiệu đồng bộ số dư/sổ cái và kiểm soát cache/hold (K08)`
  - *(Commit bàn giao K09 sẽ đứng ngay sau `3f719b7`, chỉ chứa file tài liệu này.)*
- **Ranh giới file `git diff --name-only origin/main...HEAD` (8 file + file tài liệu K09):**
  - `apps/mobile/src/features/wallet/{index.ts, ledger.query.ts, types.ts, wallet.query.ts, wallet.sync.ts}`
  - `apps/mobile/src/features/payment/{payment.query.ts, usePaymentPreview.ts}`
  - `tests/mobile-wallet-sync-k08.test.ts`
  - **Xác nhận:** `0` thay đổi vào `package.json`, `package-lock.json`, `apps/mobile/package.json`, `packages/api-client/**`, `apps/mobile/src/app/**`, `apps/mobile/src/features/{auth,funding,qr,profile,utilities,notifications}/**`, `fixtures.ts`.

### Backend (`d:\PTPMHDV_Backend` — nhánh `feature/wallet-payment`)
- **SHA `origin/main` đã đối chiếu:** `c613cd0` (đã merge PR #82, #83).
- **Chuỗi Commit SHAs của Khoa:**
  - `ce3d524` — `docs (wallet-payment): Thêm cam kết hợp đồng theo yêu cầu tuần 5 K01`
  - `c9ff2f3` — `feat(payment,merchant): chốt contract C08 và triển khai thanh toán Merchant qua QR đã ký (K06)`
  - `95ff189` — `test(wallet,payment): bổ sung bộ kiểm thử regression lõi tiền và bằng chứng DB/ledger (K07)`
- **Ranh giới file `git diff --name-only origin/main...HEAD` (4 file K07):**
  - `docs/evidence/k07-money-core-regression.md`
  - `services/payment-service/tests/{k07-p2p-worker.ts, k07-regression-a2-a4-refund.test.ts}`
  - `services/wallet-service/tests/k07-regression-a1-a9.test.ts`

---

## 2. Bảng API & Contract đã đối chiếu (`C01`, `C02`, `C05–C09`, `C12`)

| Endpoint | Method | Header bắt buộc | Response shape đã chốt | Mã lỗi chính đã map | Khớp Backend |
|---|---|---|---|---|---|
| `/api/wallets/me` | `GET` | `Authorization: Bearer` | `{ id, userId, balance, heldBalance, availableBalance, currency, status, kycTier, dailyLimit?, dailyUsed?, monthlyLimit?, monthlyUsed?, updatedAt }` (A8: `balance - heldBalance === availableBalance`) | `404 WALLET_NOT_FOUND`, `423 WALLET_LOCKED`, `401 SESSION_EXPIRED` | Khớp 100% (`C01`) |
| `/api/wallets/me/ledger` | `GET` | `Authorization: Bearer` | `{ items: LedgerEntry[], nextCursor: string \| null }` (`id` chuỗi không ép UUID, 5 `transferType`, dùng `balanceAfter` lịch sử, không giả lập `pending`) | `400 INVALID_CURSOR`, `404 WALLET_NOT_FOUND` | Khớp 100% (`C02`) |
| `/api/users/lookup?q=` | `GET` | `Authorization: Bearer` | `{ authUserId, maskedName }` (`authUserId` dùng làm `destinationUserId`, chặn tự chuyển) | `404 RECIPIENT_NOT_FOUND`, `429` (`Retry-After`) | Khớp 100% (`C06`) |
| `/api/payments/p2p/quote` | `POST` | `Authorization: Bearer` | `{ destinationUserId, amount, fee, expiresAt }` (tính `totalDebit` bằng `BigInt`, fallback 60s chống lệch đồng hồ) | `400 SELF_TRANSFER_NOT_ALLOWED`, `400/422 INSUFFICIENT_FUNDS`, `422 LIMIT_EXCEEDED`, `404 DESTINATION_WALLET_NOT_FOUND` | Khớp 100% (`C07`) |
| `/api/payments/p2p/checkout` | `POST` | `Authorization`, `Idempotency-Key` (CSPRNG UUID) | `{ ...Payment, replayed }` (giữ key qua lỗi bất định, xoay key sau lỗi xác định) | `409 CHECKOUT_FAILED`, `409 IDEMPOTENCY_REQUEST_IN_PROGRESS`, `422 IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`, `503 WALLET_UNAVAILABLE` | Khớp 100% (`C05`, `C07`) |
| `/api/payments/:id/confirm` | `POST` | `Authorization`, `X-Transaction-Token` (1 lần, không lưu RAM/log) | `{ status }` (hoặc full `Payment`), tin kết quả cuối kể cả khi `GET` đồng bộ lỗi | `410 PAYMENT_EXPIRED`, `503 PAYMENT_PROCESSING`, `409 TXN_TOKEN_REUSED`, `401 TXN_TOKEN_EXPIRED`, `403 TXN_TOKEN_MISMATCH` | Khớp 100% (`C05`, `C07`) |
| `/api/payments/:id` | `GET` | `Authorization: Bearer` | `PaymentRecordDto` (đủ 9 `PaymentStatus`: `PENDING`, `PROCESSING`, `SUCCESS`, `FAILED`, `REFUNDED`, `REFUNDING`, `REFUND_FAILED`, `CANCELLED`, `EXPIRED` + fallback `unknown`) | `404 NOT_FOUND`, `403 FORBIDDEN` | Khớp 100% (`C12`) |
| `/api/merchants/qr/resolve` & `/api/payments/merchant/checkout` | `POST` | `Authorization` / `x-internal-key`, `Idempotency-Key` | Resolve ẩn `ownerId` với user, trả `ownerId` nội bộ; checkout `.strict()` không nhận `merchantId` từ client, chặn `MERCHANT` trên `/checkout` cũ | `400 INVALID_QR`, `403 MERCHANT_CHECKOUT_REQUIRED`, `409 MERCHANT_NOT_ACTIVE`, `409 MERCHANT_REFUND_NOT_SUPPORTED`, `503 MERCHANT_UNAVAILABLE` | Khớp 100% (`C08`, Backend K06) |

---

## 3. Public Exports & Điểm ghép cho Nhóm

### Gửi Đạt (`D04` Navigation & `D05` PIN dùng chung)
- Export công khai tại `apps/mobile/src/features/payment/index.ts`:
  - `PaymentPinRequest`: `{ requestId, paymentId, amount, recipientMaskedName, fee, totalDebit, holdExpiresAt }` (`amount` đã chuẩn hóa khớp `/^\d+$/`, không có `.00`).
  - `PaymentPinHandlers`: `{ submitToken: (transactionToken: string) => void; cancel: () => void }`.
  - Prop `onRequestPin?: (request: PaymentPinRequest, handlers: PaymentPinHandlers) => void` trên `PaymentScreen` và `usePaymentPreview`.
- Đề xuất ghép trong `MobileNavigator.tsx` (`case 'payment'`): truyền `onRequestPin` mở modal PIN thật D05 gọi `POST /api/auth/pin/verify`, thành công gọi `handlers.submitToken(token)` (1 lần duy nhất), hủy gọi `handlers.cancel()`. Lưu ý `nextPreviewStep` ở `navigation.ts` đang trỏ `payment/quote → auth/verify` (mẫu giả) nên Live mode không gọi `navigation.onNext` từ `quote`/`confirm`.

### Gửi Hữu (`H06` nạp/rút, `H09` QR merchant) & Nguyên (`N06` tiện ích/hoàn tiền)
- Export công khai tại `apps/mobile/src/features/wallet/index.ts`:
  - `syncWalletAfterOrder(ownerId, { reason, scope?, referenceId? })`
  - `invalidateWalletAndLedger(ownerId?)`
  - `subscribeWalletSync(ownerId, listener)`
- Đoạn tích hợp chuẩn (3 dòng — không ném lỗi làm hỏng màn biên lai, không cộng trừ số dư local):
  ```ts
  import { syncWalletAfterOrder } from '../wallet'
  // Hữu (H06 nạp/rút, H09 QR merchant):
  void syncWalletAfterOrder(ownerId, { reason: 'topup' | 'cashout' | 'merchant', referenceId: orderId })
  void syncWalletAfterOrder(ownerId, { reason: 'hold' | 'release', referenceId: cashoutId }) // wallet-only, 0 gọi ledger
  // Nguyên (N06 tiện ích & hoàn tiền):
  void syncWalletAfterOrder(ownerId, { reason: 'utility' | 'refund', referenceId: orderId })
  ```
- *Ghi nhận đối chiếu `origin/main` (`309a858` của Hữu):* `funding` và `qr` của Hữu trên `origin/main` chưa gọi `syncWalletAfterOrder` do K08 mới hoàn tất trên nhánh Khoa — sẵn sàng để Hữu nối ngay sau khi merge.

---

## 4. Kết quả Review chéo P0/P1 & Danh sách file đã đọc

### Kết quả phân loại lỗi
- **Lỗi P0 (chặn merge):** **0 lỗi P0**.
- **Lỗi P1 (nghiệp vụ nghiêm trọng):** **0 lỗi P1**.
- **Lỗi ngoài phạm vi (chờ owner khác):** Không có lỗi mới; ghi nhận phụ thuộc `D04`/`D05` (Đạt) và nối `syncWalletAfterOrder` phía `funding`/`qr`/`utilities` (Hữu, Nguyên).
- **Ghi nhận P2 (không chặn merge — theo dõi sau Tuần 5):**
  1. `apps/mobile/src/features/wallet/wallet.schema.ts:39-42`: dùng `Number(raw.id)` / `Number(raw.walletId)` để chuẩn hóa ID số nguyên dương của ví (không áp dụng cho trường tiền tệ, an toàn với PostgreSQL `Int` autoincrement).
  2. `apps/mobile/src/features/payment/payment.adapter.ts:964`: chỉ nhắc chuỗi `60.000 ₫` / `DEMO-P2P-001` trong JSDoc comment, 0 xuất hiện trong code thực thi Live.

### Danh sách file đã đọc / quét tĩnh trong Bước 1
- **Đã đọc & quét tĩnh (22/22 file trong folder Khoa FE):**
  - `wallet/` (14 file): `types.ts`, `wallet.schema.ts`, `wallet.adapter.ts`, `wallet.query.ts`, `wallet.sync.ts`, `ledger.schema.ts`, `ledger.adapter.ts`, `ledger.query.ts`, `useWalletPreview.ts`, `WalletScreen.tsx`, `WalletHistory.tsx`, `WalletTransactionDetail.tsx`, `fixtures.ts`, `index.ts`.
  - `payment/` (8 file): `types.ts`, `payment.schema.ts`, `payment.adapter.ts`, `payment.query.ts`, `usePaymentPreview.ts`, `PaymentScreen.tsx`, `fixtures.ts`, `index.ts`.
- **Đã đối chiếu Backend:** `wallet-service/src/controllers/wallet.controller.ts` (A8), `payment-service/src/{services/payment.service.ts, services/merchant-payment.service.ts, clients/merchant.client.ts, validations/payment.validation.ts}` + toàn bộ 48 file `.ts` quét bằng AST Guard K16/K21.
- **Chưa đọc trực tiếp toàn bộ:** các folder owner khác (`auth`, `funding`, `qr`, `profile`, `utilities`, `notifications`) ngoài `index.ts` và 2 dòng đối chiếu import trên `origin/main`.

---

## 5. Bảng Nghiệm Thu Test T10–T16 & Hồi Quy K08 (Có cột Reviewer)

| Mã Test | Contract | Hạng mục | Bằng chứng / File test thật | Cách xác minh | Trạng thái tự động | Máy thật Android | Reviewer |
|---|---|---|---|---|---|---|---|
| **T10** | `C01`, `C06` | Wallet Overview, hạn mức & BigInt > `MAX_SAFE_INTEGER` | `tests/mobile-wallet-k02.test.ts` (11/11 ca) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04) | [ ] Đạt duyệt |
| **T11** | `C02`, `C06` | Ledger cursor pagination, lọc, tìm kiếm & chi tiết `recordId` | `tests/mobile-ledger-k03.test.ts` (10/10 ca) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04) | [ ] Đạt duyệt |
| **T12** | `C05`, `C06`, `C07` | P2P recipient lookup, 429 cooldown, draft RAM & live quote | `tests/mobile-payment-k04.test.ts` (8/8 ca) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04) | [ ] Đạt duyệt |
| **T13** | `C05`, `C07` | P2P checkout idempotency, chuẩn hóa `amount` & one-time PIN token | `tests/mobile-payment-k05.test.ts` (nhóm 1–2) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04/D05) | [ ] Đạt duyệt |
| **T14** | `C07`, `C12` | UNKNOWN polling backoff, đủ 9 `PaymentStatus`, biên lai thật & C06 abort | `tests/mobile-payment-k05.test.ts` (nhóm 3–6) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04/D05) | [ ] Đạt duyệt |
| **Hồi quy K08 (`T24`/`T27`)** | `C06`, `C09`, `A8` | Tín hiệu đồng bộ `syncWalletAfterOrder`, stale in-flight, `pendingResync`, multi-filter & A8 | `tests/mobile-wallet-sync-k08.test.ts` (7/7 ca) | Chạy lại | **PASS** | `MANUAL_PENDING` (chờ D04/H06/N06) | [ ] Đạt duyệt |
| **T15** | `C07`, `A1`, `A9`, `K14`, `K17` | A1-Wallet 10×, A1-P2P 10× + đa tiến trình (`wallet-service:3104`), A9+S6 10×, K14, K17 FULL (`SUM=0`) | `Backend/docs/evidence/k07-money-core-regression.md` + `guard:transactions` | Đối chiếu bằng chứng K07 + Chạy lại guard/tsc | **PASS (theo bằng chứng K07)** | N/A (Backend) | [ ] Đạt duyệt |
| **T16** | `C07`, `C08`, `C12`, `A4`, `K13` | A4 single-use `jti`, Refund Saga 4 ca worker + kill-worker, K06 Merchant QR & chặn refund merchant | `Backend/docs/evidence/k07-money-core-regression.md` + `k06-merchant-payment.test.ts` (7/7) + `k16-transaction-static-guard.test.ts` (5/5) | Chạy lại (K06/K16) + Đối chiếu bằng chứng K07 (DB) | **PASS** | N/A (Backend) | [ ] Đạt duyệt |

---

## 6. Tóm tắt kết quả các lệnh kiểm tra (Log đầy đủ lưu ngoài repo tại `D:\k09-logs\`)

- **Mô tả kiểm tra:**
  - `npm run check` (Frontend): chạy tuần tự `eslint .`, `check:pages` (quét import mạng trực tiếp & `Number()` trong pages Web), `tsc -b --noEmit`, `npm test` (toàn bộ 110 bài test Web + Mobile), và `vite build`.
  - `npm run guard:transactions` (Backend): quét AST toàn bộ `payment-service/src` chặn mọi lời gọi `walletClient`, HTTP/network I/O hoặc `setTimeout` bên trong `prisma.$transaction` (K16/K21).

| Repo | Lệnh | Exit | Tóm tắt gốc | File log đầy đủ |
|---|---|---:|---|---|
| Frontend | `npm test` | `0` | `tests 110 \| pass 110 \| fail 0` (11.76s) | `D:\k09-logs\fe-npm-test.log` |
| Frontend | `npm run typecheck --workspace @finvault/mobile` | `0` | `tsc --noEmit` — 0 lỗi | `D:\k09-logs\fe-mobile-typecheck.log` |
| Frontend | `npm run test --workspace @finvault/api-client` | `0` | `tests 15 \| pass 15 \| fail 0` (0.92s) | `D:\k09-logs\fe-api-client-test.log` |
| Frontend | `npm run check` | `0` | `eslint` 0 errors / 16 pre-existing warnings; `check:pages` 0 lỗi; `tsc` 0 lỗi; `110/110` tests PASS; `vite build` 1.46s | `D:\k09-logs\fe-npm-check.log` |
| Backend | `npm run guard:transactions` | `0` | Quét 48 file `.ts`, 31 khối `prisma.$transaction`, **0 vi phạm** | `D:\k09-logs\be-guard-transactions.log` |
| Backend | `npx tsx --test tests/k06-merchant-payment.test.ts tests/k16-transaction-static-guard.test.ts` | `0` | `tests 12 \| pass 12 \| fail 0` (7/7 K06 + 5/5 K16) | `D:\k09-logs\be-k06-k16-tests.log` |
| Backend | `npx tsc --noEmit` (`payment-service` & `wallet-service`) | `0` | 0 lỗi TypeScript trên cả 2 service | `D:\k09-logs\be-payment-tsc.log`, `D:\k09-logs\be-wallet-tsc.log` |

- **Phân loại lỗi mới vs baseline cũ:** **0 lỗi mới phát sinh** trên toàn bộ các lệnh kiểm tra. Baseline cũ `finvault.publisher.test.ts` (6 ca refund envelope cũ trong `payment-service` ngoài phạm vi K06/K07) đã ghi nhận từ K07 là pre-existing.

---

## 7. Giới hạn đã biết & Rủi ro còn lại
1. **RAM-only P2P hold:** Trạng thái đơn P2P chỉ giữ trong RAM (theo C05/C06); nếu người dùng đóng hẳn app khi đơn đang `PENDING` giữ tiền thì không tự khôi phục giao diện giữ tiền khi mở lại app — khoản tạm giữ sẽ tự giải tỏa về số dư khả dụng khi quá `holdExpiresAt` (5 phút).
2. **Chưa có thao tác chủ động hủy đơn giữ tiền trên Mobile:** Backend đã có `POST /api/payments/:id/cancel`, nhưng `@finvault/api-client` chưa có wrapper `api.payments.cancel(id)`.
3. **Phụ thuộc tích hợp để nghiệm thu thiết bị Android thật:** Cần Đạt hoàn tất ghép `D04` (navigator sau đăng nhập trong `AppRoot.tsx`) và `D05` (modal PIN thật gọi `/api/auth/pin/verify` truyền qua `onRequestPin`), cũng như Hữu/Nguyên gắn `syncWalletAfterOrder` vào luồng nạp/rút/QR/tiện ích.
4. **Giới hạn Merchant K06 đã ghi trong C08:** Chưa có trạng thái `SUSPENDED`; QR tĩnh không chứa số tiền; chủ merchant chưa nhận thông báo vì `receiverId` là `merchantId`; hoàn tiền merchant tạm chặn `409 MERCHANT_REFUND_NOT_SUPPORTED` chờ thiết kế trích nguồn ví `MERCHANT`.

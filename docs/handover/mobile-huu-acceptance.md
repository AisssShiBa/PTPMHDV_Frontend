# Bàn giao & Nghiệm thu Mobile — Hữu (H01–H10)

**Ngày cập nhật:** 2026-12-01  
**Base Git SHA:**
- Backend (`PTPMHDV_Backend`, nhánh `Huu`): `3cd56019a177f36922bd0d0c18bfcdedd3d52f61` (+ thay đổi cục bộ chưa commit)
- Frontend (`PTPMHDV_Frontend`, nhánh `Huu`): `acf77ab43adc940e063e37a5c3be09dfe7dfc03f` (+ thay đổi cục bộ chưa commit)

> **Nguyên tắc nghiệm thu trung thực:** Không ghi `PASS` cho camera Android, upload ảnh thật, hay VNPAY sandbox thật khi chưa chạy trực tiếp trên thiết bị/stack live. Mỗi hạng mục dưới đây tách rõ **Unit/Contract** với **Live Android/Stack**.

---

## 1. Contract đã chốt (C05, C06, C08, C09, C10, C14)

| Contract | Phạm vi | Endpoint / Quy ước chính |
| --- | --- | --- |
| **C05** | Idempotency & tiền chuỗi | Toàn bộ số tiền dùng `string` + `BigInt`; `Idempotency-Key` giữ cố định cho cùng intent khi retry/timeout. |
| **C06** | Profile & KYC | `GET /api/users/me`, `GET/PUT /api/users/by-auth/:authUserId` (chỉ gửi `fullName`/`phone`/`address`, giữ `null` khác `""`, chặn `kycTier`/`kycStatus`); `GET /api/users/me/kyc`, `POST /api/users/kyc/documents` (multipart `idNumber`/`front`/`back`, JPEG/PNG ≤ 5 MiB). Tách riêng `authUserId` và `profile.id`. |
| **C08** | Xác minh QR Merchant | `POST /api/merchants/qr/verify` (Gateway authenticated user, **không** `requireOwner`, `Cache-Control: no-store`). Body `{ token }`. Xác minh HMAC-SHA256 trên server bằng `MERCHANT_QR_SECRET` (không đặt secret trong app), kiểm tra merchant `APPROVED` + outlet thuộc merchant + TTL tùy chọn `MERCHANT_QR_TTL_MS` (mặc định `null` cho static standee QR; trả `410 QR_EXPIRED` khi quá hạn). Trả `paymentDestination: { destinationUserId: merchantId, destinationOwnerType: 'MERCHANT' }`. `POST /api/payments/p2p/quote` hỗ trợ `destinationOwnerType`. |
| **C09** | Cash-out mô phỏng | `POST /api/funding/cash-out` (`amount` chuỗi nguyên VND, `destination?` chuỗi tùy chọn tối đa 255 ký tự — không giả form ngân hàng bắt buộc), `POST /api/auth/pin/verify` gắn `paymentId = cashout.id` và `amount`, `POST /api/funding/cash-out/:id/confirm` (header `X-Transaction-Token`, không tự replay), `GET /api/funding/cash-out/:id` (`REQUESTED`/`HOLDING`/`PAYOUT_PENDING`/`SUCCEEDED`/`FAILED`). Timeout/`PAYOUT_PENDING` không tự release. |
| **C10** | Topup VNPAY | `POST /api/payments/topups` (`Idempotency-Key`, `amount` 10.000–100.000.000 VND) → `{ topupId, paymentUrl }`; mở `paymentUrl` đã kiểm HTTPS allowlist; poll `GET /api/payments/topups/:topupId` khi app foreground; **không** cộng tiền từ query return URL. |
| **C14** | Bảo mật & quyền | Không log ảnh/CCCD/PIN/token/secret; quyền camera & thư viện ảnh từ chối/hủy không crash; phụ thuộc native (`expo-image-picker`, `expo-camera`, browser/deep-link) tiêm qua port chờ Đạt (D07). |

---

## 2. Danh sách file thuộc phạm vi Hữu

- **Backend:**
  - `services/merchant-service/src/config/env.ts`
  - `services/merchant-service/src/services/qr.service.ts`, `outlet.service.ts`
  - `services/merchant-service/src/validations/merchant.validation.ts`, `controllers/merchantController.ts`, `routes/merchantRoute.ts`
  - `services/merchant-service/tests/outlets.test.ts`
  - `services/payment-service/src/clients/wallet.client.ts`, `validations/payment.validation.ts`, `controllers/payment.controller.ts`, `services/payment.service.ts`
  - `services/payment-service/tests/wallet-client.test.ts`, `tests/helpers/transaction-guard.helper.ts`
  - `.env.example` (mẫu public HTTPS không `localhost`, không secret)
- **Frontend / Mobile:**
  - `packages/api-contract/openapi.yaml`
  - `packages/api-client/src/index.ts`, `packages/api-client/tests/client.test.mjs`
  - `apps/mobile/src/features/profile/`: `types.ts`, `profile.schema.ts`, `kyc.validation.ts`, `kycMediaPicker.ts`, `ProfileForm.tsx`, `KycSection.tsx`, `ProfileScreen.tsx`, `index.ts`
  - `apps/mobile/src/features/qr/`: `types.ts`, `qrParser.ts`, `useQrPreview.ts`, `QrScreen.tsx`, `merchantQrPayment.ts`, `MerchantQrPayScreen.tsx`, `index.ts`
  - `apps/mobile/src/features/funding/`: `types.ts`, `topup.schema.ts`, `useTopupFlow.ts`, `TopupScreen.tsx`, `cashout.schema.ts`, `useCashOutFlow.ts`, `CashOutScreen.tsx`, `index.ts`
  - `tests/mobile-profile-qr.test.ts`, `.env.example`

---

## 3. Đề xuất ghép route & adapter cho Đạt (B16 / D07)

1. **Profile & KYC (`ProfileScreen`):** truyền `api.users` và `picker: KycMediaPickerPort` (bọc `expo-image-picker` từ D07).
2. **QR (`QrScreen`):** truyền `api` (`verifyMerchantQr`, `confirmQrLogin`), `camera: QrCameraScannerPort`, `renderCameraView` (bọc `expo-camera` từ D07), `onProceedToPayment={(handoff) => navigate('PaymentConfirm', handoff)}` (nối sang luồng payment/PIN dùng chung của Khoa/Đạt), `onReturnToWallet={() => navigate('WalletHome')}`.
3. **Topup (`TopupScreen`):** truyền `api` (`topups`), `browser: ExternalBrowserPort` (`Linking.openURL` / `expo-web-browser`), và nối deep-link return từ `src/app/` vào `handleReturnCallback(url)`.
4. **Cash-out (`CashOutScreen`):** truyền `api` (`cashout` + `pin`), `onRequestPin={({ paymentId, amount }) => ...}` nối sang PIN modal dùng chung (với `paymentId = cashout.id`), và `onReturnToWallet`.

---

## 4. Kết quả kiểm chứng & trạng thái H01–H10 / T08, T17–T23

### Kiểm chứng tự động đã chạy (trên working tree hiện tại)

| Cổng kiểm tra | Kết quả | Chi tiết |
| --- | --- | --- |
| `npm --prefix PTPMHDV_Frontend/apps/mobile run typecheck` | **PASS** | `tsc --noEmit` (0 lỗi) |
| `npm --prefix PTPMHDV_Frontend/packages/api-client test` | **PASS** | 15/15 test |
| `npm --prefix PTPMHDV_Frontend run contract:lint` | **PASS** | `openapi.yaml` hợp lệ (exit 0) |
| `npm --prefix PTPMHDV_Frontend run check` | **PASS** | `eslint .` (0 errors, 16 warnings sẵn có), `check:pages` (0 errors), `tsc -b --noEmit`, `tests/*.test.ts` (**74/74 PASS**), `vite build` |
| `npm --prefix PTPMHDV_Frontend run test:unit` | **PASS** | 30/30 file, **262/262 tests PASS** |
| `merchant-service` (`typecheck` + `test`) | **PASS** | **36/36 tests PASS** (bao gồm C08 `POST /api/merchants/qr/verify`) |
| `payment-service` (`build` + unit suites) | **PASS** | **42/42 PASS**, 1 skipped (DB acceptance cần `TOPUP_TEST_DATABASE_URL`), `tsc` PASS |

### Bảng trạng thái nhiệm vụ & ca kiểm thử

| Mã | Test | Code / Unit / Contract | Nghiệm thu Live Android / Stack | Ghi chú / Blocker |
| --- | --- | --- | --- | --- |
| **H01** | **T17** | **PASS** (unit + schema + api-client) | **NOT_RUN** | Chờ B16 ghép màn hình + chạy Android với user-service live |
| **H02** | **T18** | **PASS** (unit + multipart + picker safe) | **NOT_RUN** | Chờ D07 (`expo-image-picker` + quyền Android) + Web Admin live |
| **H03–H04** | **T08, T19** | **PASS** (C08 BE 36/36 + parser + preview) | **NOT_RUN** | Chờ D07 (`expo-camera` + quyền Android) + Web QR login live |
| **H05** | **T20** | **PASS** (C08 + MERCHANT quote + handoff) | **NOT_RUN** | Chờ ghép route payment/PIN của Khoa/Đạt + kiểm ledger DB live |
| **H06** | **T21** | **PASS** (topup intent/redirect/return) | **NOT_RUN** | Chờ Đạt nối `src/app/` return callback + browser ngoài |
| **H07–H08** | **T22** | **BLOCKED** (đã sửa mẫu `.env.example`) | **BLOCKED** | `VNP_TMN_CODE` trong `Backend/.env` đang trống; chưa có public HTTPS IPN/return tunnel và xác nhận từ người giữ quyền terminal VNPAY sandbox. Không dùng synthetic IPN thay sandbox thật. |
| **H09** | **T23** | **PASS** (BE 20/20 + mobile schema/client) | **NOT_RUN** | Chờ stack bật `MOCK_PAYOUT_ENABLED=true` + ghép PIN modal trên Android |
| **H10** | **T17–T23** | **PASS** (0 lỗi P0/P1 ở code/lint/build) | **NOT_RUN / BLOCKED (T22)** | Chờ hoàn tất B16/D07 trên thiết bị Android thật và gỡ blocker H07/H08 |

Nếu hệ điều hành đã ngừng hiện hộp thoại xin quyền camera, màn Quét hiển thị nút **Mở Cài đặt**. Sau khi bật quyền Máy ảnh và quay lại app, màn Quét tự kiểm tra quyền và mở camera. Khi thử bằng Expo Go, quyền Máy ảnh nằm trong phần cài đặt của Expo Go.

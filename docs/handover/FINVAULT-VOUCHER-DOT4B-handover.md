# Báo cáo Bàn giao — FINVAULT VOUCHER ĐỢT 4B (`FE-04`, `FE-05`, `FE-06`)

- **Ngày hoàn thành:** 2026-12-25
- **Repo:** `D:\HOCTAP\PTPMHDV\PTPMHDV_Frontend`
- **Nhánh làm việc:** `nguyen`
- **Base `origin/main`:** `64edb8b` (`Already up to date`, 0 xung đột)
- **Commit cuối Đợt 4A:** `80706d6`

---

## 1. Bảng các commit Đợt 4B trên nhánh `nguyen`

| Thứ tự | SHA | Commit message | Phạm vi |
| --- | --- | --- | --- |
| 1 | `942a462` | `feat(voucher): add reusable VoucherPickerModal with eligibility grouping` | `FE-04` |
| 2 | `1d1ae4e` | `feat(utilities): integrate voucher picker, preview, and idempotent checkout` | `FE-05` |
| 3 | `3d0881b` | `feat(transactions): display applied voucher details in receipt and transaction modal` | `FE-06` |
| 4 | `423a6fd` | `test(voucher): add tests for VoucherPickerModal, checkout integration, and receipt display` | Vitest tests |
| 5 | *(commit tài liệu hiện tại)* | `docs(voucher): add Dot 4B frontend handover report` | Báo cáo bàn giao |

---

## 2. Mọi thay đổi runtime (liệt kê đầy đủ)

> Không thêm dependency mới. Pages tuân thủ 100% trang mỏng (`npm run check:pages`: 0 lỗi). Không dùng `Number()` / `parseFloat()` trên tiền tệ (`static-money-rules.test.ts`: PASS).

| File | Loại thay đổi | Mô tả chi tiết |
| --- | --- | --- |
| `src/features/voucher/components/VoucherPickerModal.tsx` | Thêm mới | Modal dùng chung gọi `GET /api/vouchers/me?status=CLAIMED&paymentType=...&amount=...`, tách rõ 2 nhóm **"Đủ điều kiện"** và **"Chưa đủ điều kiện"** (kèm `missingAmount` qua `formatVnd` hoặc lý do cụ thể), hỗ trợ chọn/bỏ chọn mã và link "Săn thêm voucher". Sẵn sàng cho cả `MERCHANT_QR`, `PHONE_TOPUP`, `BILL_PAYMENT`. |
| `src/features/voucher/index.ts` | Sửa | Export `VoucherPickerModal` và `VoucherPickerModalProps`. |
| `src/features/utilities/types.ts` | Sửa | Thêm `voucherCode?` vào `TopupPayload`, `BillPayPayload`; thêm `finalAmount?`, `voucherCode?` vào `UtilityOrderView`. |
| `src/features/utilities/schemas.ts` | Sửa | Nối `|voucher:${voucherCode}` vào `topupIntent` và `billPayIntent` khi có `voucherCode` (giữ nguyên chuỗi cũ khi không có) để `resolveIdempotencyKey` tự động sinh `Idempotency-Key` mới khi thêm/đổi/bỏ mã; mở rộng `buildBillPayPayload` nhận `voucherCode?`. |
| `src/features/utilities/errors.ts` | Sửa | Bổ sung helper `isVoucherErrorCode(code)` phục vụ tự động bỏ chọn voucher khi backend trả mã lỗi `VOUCHER_*`. |
| `src/features/utilities/components/PaymentSummary.tsx` | Sửa | Thêm hàng chọn/xóa mã giảm giá, hiển thị **Số tiền gốc**, **Giảm giá voucher (`-X ₫`)**, **Số tiền thực trả** (`finalAmount`), tính số dư còn lại và kiểm tra `insufficient` theo số tiền thực trả (hỗ trợ cả trường hợp `0 ₫` khi voucher giảm 100%). |
| `src/features/utilities/components/UtilitiesWorkspace.tsx` | Sửa | Tích hợp `VoucherPickerModal`, gọi `POST /api/vouchers/preview` khi chọn mã hoặc đổi mệnh giá, truyền `voucherCode` khi checkout, tự bỏ chọn mã lỗi khi gặp `VOUCHER_*`, truyền đúng **`finalAmount`** (`order.finalAmount ?? order.amount`) vào `PinModal` để khớp `Payment.amount` trên backend, invalidate `voucherKeys.all` sau confirm. |
| `src/features/utilities/components/OrderStatusPanel.tsx` | Sửa | Hiển thị khối **Mã voucher**, **Giá gốc**, **Tiết kiệm** (`-discountAmount`), **Thực trả** (`finalAmount`) trên biên lai đơn tiện ích khi có áp voucher. |
| `src/features/payment/types/payment.types.ts` | Sửa | Mở rộng `PaymentRecord` thêm 4 trường nullable `originalAmount`, `discountAmount`, `voucherCode`, `userVoucherId`. |
| `src/features/payment/api/payment.queries.ts` | Sửa | Export hook `usePaymentDetail(paymentId)` (`retry: false`). |
| `src/features/payment/index.ts` | Sửa | Export `usePaymentDetail` ra ngoài feature `payment`. |
| `src/features/wallet/components/WalletTransactions.tsx` | Sửa | Trong Dialog chi tiết giao dịch: khi `selectedTxn.type === 'PAYMENT'` và `refCode` là UUID, gọi `usePaymentDetail` (bỏ qua êm nếu 404/không có) và hiển thị khối **"Ưu đãi Voucher đã áp dụng"** gồm Mã voucher, Giá gốc, Tiết kiệm, Số tiền thực trả. |

### Ghi chú về Merchant QR checkout trên web & Chuyển tiền P2P
- **Merchant QR checkout trên web:** Quét toàn bộ `src/` xác nhận web hiện chưa có màn hình Merchant QR checkout riêng (`/payments/merchant/checkout` hiện chỉ tồn tại ở `apps/mobile`). `VoucherPickerModal` đã hỗ trợ đầy đủ `paymentType="MERCHANT_QR"`, sẵn sàng gắn ngay khi mở màn Merchant QR trên web.
- **Chuyển tiền P2P (`TransferForm`):** Giữ nguyên **không có** UI chọn voucher (đã xác nhận bằng test tự động trong `src/test/voucher-checkout.test.tsx`).

### File test mới (không ảnh hưởng runtime production)
- `src/test/voucher-checkout.test.tsx`

---

## 3. Bảng kết quả kiểm thử & Output THÔ

| Hạng mục | Nhãn | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| `eslint` trên toàn bộ 13 file Đợt 4B | `UNIT` | **PASS** | 0 errors (chỉ có 1 warning `no-lonely-if` có sẵn ở dòng 74 của `WalletTransactions.tsx`, không thuộc phần code mới) |
| `npm run check:pages` | `UNIT` | **PASS** | Đã quét 24 file; 0 lỗi import, 0 cảnh báo |
| `npm run typecheck` (`tsc -b --noEmit`) | `UNIT` | **PASS** | 0 lỗi TypeScript |
| `npm run build` (`tsc -b && vite build`) | `UNIT` | **PASS** | Build thành công 2307 modules |
| `npm run test:unit` (Vitest toàn bộ) | `UNIT` | **PASS** | **35/35 file, 288/288 tests PASS** (gồm `voucher-checkout.test.tsx` 6/6, `voucher.test.tsx` 4/4, `utilitiesFlow.test.tsx` 16/16, `transactions.test.tsx` 5/5, `static-money-rules.test.ts` 5/5) |
| Quét secret trên `git diff 80706d6..HEAD` | `UNIT` | **PASS** | `NO_SECRETS_FOUND` |

### 3.1. Output THÔ — `check:pages`, `typecheck`, `build`, `test:unit` (`UNIT`)

```text
=== CHECK:PAGES ===
> frontend@0.0.0 check:pages
> node scripts/check-thin-pages.mjs

Đã quét 24 file; lỗi import: 0; cảnh báo cần rà soát: 0.
Không phát hiện import mạng trực tiếp bị cấm trong phạm vi kiểm tra.

=== TYPECHECK ===
> frontend@0.0.0 typecheck
> tsc -b --noEmit

=== NPM RUN BUILD ===
> frontend@0.0.0 build
> tsc -b && vite build

✓ 2307 modules transformed.
dist/assets/AdminVouchersPage-Xr8N3mtM.js                          0.14 kB │ gzip:   0.14 kB
dist/assets/VouchersPage-BHGoIdPi.js                               0.14 kB │ gzip:   0.14 kB

=== NPM RUN TEST:UNIT (VITEST) ===
 ✓ src/test/voucher-checkout.test.tsx (6 tests) 1992ms
   ✓ VoucherPickerModal [FE-04] > fetches /vouchers/me with paymentType & amount, groups eligible vs ineligible with missingAmount, and allows selecting/clearing  517ms
   ✓ UtilitiesWorkspace Voucher Integration [FE-05] > previews selected voucher, sends voucherCode on checkout, and auto-clears voucher on backend VOUCHER_* error  1111ms
 ✓ src/test/transactions.test.tsx (5 tests) 1122ms
 ✓ src/test/dashboard.test.tsx (5 tests) 1020ms
 ✓ src/test/static-money-rules.test.ts (5 tests) 18ms
 ✓ src/test/utilitiesFlow.test.tsx (16 tests) 19606ms

 Test Files  35 passed (35)
      Tests  288 passed (288)
   Duration  25.24s
```

---

## 4. Nội dung mô tả PR trọn bộ Frontend (`FE-01` → `FE-08`, `nguyen -> main`)

```markdown
## FinVault Voucher — Trọn bộ Frontend Web MVP (`FE-01` → `FE-08`)

Triển khai đầy đủ tính năng Voucher trên Web (tuân thủ `AGENTS.md`: trang mỏng, đóng gói feature `@/features/voucher`, tiền tệ `string`/`BigInt`, 4 trạng thái UI, thông báo lỗi tiếng Việt):

- **FE-01 & FE-08 (`src/features/voucher/`, `src/lib/apiResponse.ts`):** Types, API client 7 endpoint Gateway, TanStack Query hooks + `voucherKeys`, Zod schema không dùng `Number()` cho tiền, và map đầy đủ 8 mã lỗi `VOUCHER_*`.
- **FE-02 & FE-03 (`/app/vouchers`, `WalletDashboard`):** Trang Kho Voucher 2 tab ("Săn Voucher" & "Kho Voucher của tôi"), redirect `/vouchers -> /app/vouchers`, mục menu `MainLayout` và banner `VoucherDashboardBanner` trên trang chủ Ví.
- **FE-04 (`VoucherPickerModal`):** Modal chọn mã dùng chung tách 2 nhóm "Đủ điều kiện" và "Chưa đủ điều kiện" (hiển thị `missingAmount` hoặc lý do).
- **FE-05 (`UtilitiesWorkspace`, `PaymentSummary`, `schemas.ts`):** Tích hợp chọn & xem trước voucher (`POST /vouchers/preview`), hiển thị Giá gốc / Giảm giá / Thực trả, tự sinh `Idempotency-Key` mới khi đổi hoặc bỏ `voucherCode`, truyền đúng `finalAmount` vào `PinModal`, tự bỏ chọn mã lỗi khi backend trả `VOUCHER_*`. Không hiển thị voucher ở màn Chuyển tiền P2P (`TransferForm`).
- **FE-06 (`OrderStatusPanel`, `WalletTransactions`):** Hiển thị Mã voucher, Giá gốc, Tiết kiệm và Thực trả trên biên lai đơn tiện ích và Dialog chi tiết giao dịch.
- **FE-07 (`/admin/vouchers`):** Trang quản trị chiến dịch Voucher (bảng thống kê, lọc/tìm kiếm, form tạo mới RHF + Zod, tạm dừng/kích hoạt lại có `ConfirmDialog`, mục menu `AdminLayout`).

### Kiểm thử
- `npm run check:pages`: PASS (24 trang, 0 lỗi).
- `npm run typecheck`: PASS (0 lỗi).
- `npm run build`: PASS (2307 modules).
- `npm run test:unit`: **35/35 files, 288/288 tests PASS** (gồm `voucher.test.tsx`, `voucher-checkout.test.tsx`, `static-money-rules.test.ts`, `utilitiesFlow.test.tsx`, `transactions.test.tsx`).
```

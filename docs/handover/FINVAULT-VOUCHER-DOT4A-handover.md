# Báo cáo Bàn giao — FINVAULT VOUCHER ĐỢT 4A (`FE-01`, `FE-02`, `FE-03`, `FE-07`, `FE-08`)

- **Ngày hoàn thành:** 2026-12-25
- **Repo:** `D:\HOCTAP\PTPMHDV\PTPMHDV_Frontend`
- **Nhánh làm việc:** `nguyen`
- **Base `origin/main` đã merge:** `64edb8b` (fast-forward từ `929d87d..64edb8b`, 0 xung đột)

---

## 1. Bảng các commit Đợt 4A trên nhánh `nguyen`

| Thứ tự | SHA | Commit message | Phạm vi |
| --- | --- | --- | --- |
| 1 | `856adc0` | `feat(voucher): add voucher types, API client, TanStack queries, and error messages` | `FE-01`, `FE-08` |
| 2 | `53e03b1` | `feat(voucher): add /app/vouchers page and wallet dashboard shortcut banner` | `FE-02`, `FE-03` |
| 3 | `3839db2` | `feat(admin): add /admin/vouchers campaign management page` | `FE-07` |
| 4 | `869a567` | `test(voucher): add unit and component tests for voucher pages and error mapping` | Vitest tests |
| 5 | *(commit tài liệu hiện tại)* | `docs(voucher): add Dot 4A frontend handover report` | Báo cáo bàn giao |

---

## 2. Mọi thay đổi runtime (liệt kê đầy đủ)

> Không thêm dependency mới. Pages tuân thủ 100% trang mỏng (`npm run check:pages`: 0 lỗi). Không dùng `Number()` / `parseFloat()` trên tiền tệ (`static-money-rules.test.ts`: PASS).

| File | Loại thay đổi | Mô tả chi tiết |
| --- | --- | --- |
| `src/lib/apiResponse.ts` | Sửa | Map đầy đủ 8 mã lỗi voucher (`VOUCHER_NOT_FOUND`, `VOUCHER_EXPIRED`, `VOUCHER_OUT_OF_QUOTA`, `VOUCHER_ALREADY_CLAIMED`, `VOUCHER_MIN_ORDER_NOT_MET`, `VOUCHER_NOT_APPLICABLE`, `VOUCHER_IN_USE`, `VOUCHER_CODE_ALREADY_EXISTS`) sang thông báo tiếng Việt thân thiện. |
| `src/features/voucher/types/voucher.types.ts` | Thêm mới | Định nghĩa kiểu TypeScript strict cho Voucher, UserVoucher, Preview, AdminVoucher (toàn bộ số tiền là `string` / `string | null`). |
| `src/features/voucher/api/voucher.api.ts` | Thêm mới | Tích hợp 7 endpoint Gateway qua `api` + `unwrap`. |
| `src/features/voucher/api/voucher.queries.ts` | Thêm mới | Query key factory `voucherKeys` và 7 TanStack Query hooks (`useAvailableVouchers`, `useClaimVoucher`, `useMyVouchers`, `usePreviewVoucher`, `useAdminVouchers`, `useCreateAdminVoucher`, `useUpdateAdminVoucherStatus`). |
| `src/features/voucher/schemas/voucher.schema.ts` | Thêm mới | Zod schema `createAdminVoucherSchema` validate bằng regex/`BigInt` (chặn `WALLET_TRANSFER`, kiểm tra `endAt > startAt`). |
| `src/features/voucher/utils/voucherFormat.ts` | Thêm mới | Helper hiển thị mức giảm (`formatVnd`), loại dịch vụ áp dụng, trạng thái và tiến độ quota. |
| `src/features/voucher/components/VouchersWorkspace.tsx` | Thêm mới | Giao diện 2 tab "Săn Voucher" & "Kho Voucher của tôi" (đủ 4 trạng thái Loading/Error/Empty/Success, nút Lưu mã, lọc trạng thái `CLAIMED`/`RESERVED`/`USED`/`EXPIRED`). |
| `src/features/voucher/components/VoucherDashboardBanner.tsx` | Thêm mới | Banner shortcut Kho Voucher trên trang chủ Ví, hiển thị số mã `CLAIMED` có thể dùng và dẫn nhanh tới `/app/vouchers`. |
| `src/features/voucher/components/AdminVoucherManager.tsx` | Thêm mới | Trang quản trị chiến dịch Voucher: bảng thống kê, lọc trạng thái + tìm kiếm, Dialog tạo voucher mới (RHF + Zod), `ConfirmDialog` tạm dừng/kích hoạt lại. |
| `src/features/voucher/index.ts` | Thêm mới | Điểm export duy nhất của feature `voucher`. |
| `src/pages/VouchersPage.tsx` | Thêm mới | Trang mỏng chỉ render `<VouchersWorkspace />`. |
| `src/pages/AdminVouchersPage.tsx` | Thêm mới | Trang mỏng chỉ render `<AdminVoucherManager />`. |
| `src/app/routePages.ts` | Sửa | Đăng ký lazy `VouchersPage` và `AdminVouchersPage`. |
| `src/app/router.tsx` | Sửa | Thêm route `/app/vouchers`, redirect `/vouchers -> /app/vouchers`, và route `/admin/vouchers` (dưới `RequireRole('ADMIN')`). |
| `src/layouts/MainLayout.tsx` | Sửa | Thêm mục "Kho Voucher" (icon `Ticket`) vào `mainNavItems`. |
| `src/layouts/AdminLayout.tsx` | Sửa | Thêm mục "Quản lý Voucher" (icon `Ticket`) vào `adminNavItems`. |
| `src/features/wallet/components/WalletDashboard.tsx` | Sửa | Gắn `<VoucherDashboardBanner />` (import từ `@/features/voucher`). |

### File test mới (không ảnh hưởng runtime production)
- `src/test/voucher.test.tsx`

---

## 3. Endpoints đã tích hợp & 8 mã lỗi đã map

### Endpoints (qua Gateway `baseURL = /api`)
- `GET /vouchers` (`paymentType?`)
- `POST /vouchers/:code/claim`
- `GET /vouchers/me` (`status?`, `paymentType?`, `amount?`)
- `POST /vouchers/preview`
- `GET /admin/vouchers` (`status?`, `search?`)
- `POST /admin/vouchers`
- `PATCH /admin/vouchers/:id/status`

### 8 mã lỗi trong `src/lib/apiResponse.ts`
`VOUCHER_NOT_FOUND`, `VOUCHER_EXPIRED`, `VOUCHER_OUT_OF_QUOTA`, `VOUCHER_ALREADY_CLAIMED`, `VOUCHER_MIN_ORDER_NOT_MET`, `VOUCHER_NOT_APPLICABLE`, `VOUCHER_IN_USE`, `VOUCHER_CODE_ALREADY_EXISTS`.

---

## 4. Bảng kết quả kiểm thử & Output THÔ

| Hạng mục | Nhãn | Kết quả | Ghi chú |
| --- | --- | --- | --- |
| `eslint` trên toàn bộ file Đợt 4A | `UNIT` | **PASS** | 0 errors, 0 warnings |
| `npm run lint` toàn repo (`eslint .`) | `UNIT` | **FAIL (pre-existing ngoài phạm vi)** | 8 lỗi đều nằm trong `apps/mobile/` từ `origin/main` (`64edb8b`), 0 lỗi ở code web Đợt 4A |
| `npm run check:pages` | `UNIT` | **PASS** | Đã quét 24 file; 0 lỗi import, 0 cảnh báo |
| `npm run typecheck` (`tsc -b --noEmit`) | `UNIT` | **PASS** | 0 lỗi TypeScript |
| `npm run test` (`tests/*.test.ts`) | `UNIT` | **114 PASS / 2 FAIL (pre-existing)** | 2 lỗi đều nằm ở `tests/contracts.test.ts` (profile `NGUYEN VAN A` từ `origin/main`), không liên quan voucher |
| `npm run build` (`tsc -b && vite build`) | `UNIT` | **PASS** | Build thành công 2306 modules (`VouchersPage` 0.14 kB, `AdminVouchersPage` 0.14 kB) |
| `npm run test:unit` (Vitest toàn bộ) | `UNIT` | **PASS** | **34/34 file, 282/282 tests PASS** (gồm `voucher.test.tsx`, `static-money-rules.test.ts`, `dashboard.test.tsx`, `admin.test.tsx`, `utilitiesFlow.test.tsx`) |
| Quét secret trên `git diff origin/main..HEAD` | `UNIT` | **PASS** | `NO_SECRETS_FOUND` |

### 4.1. Output THÔ — `check:pages`, `typecheck`, `build`, `test:unit` (`UNIT`)

```text
=== CHECK:PAGES ===
> frontend@0.0.0 check:pages
> node scripts/check-thin-pages.mjs

Kiểm tra import mạng trực tiếp và cảnh báo Number(...) trong src/pages
Đã quét 24 file; lỗi import: 0; cảnh báo cần rà soát: 0.
Không phát hiện import mạng trực tiếp bị cấm trong phạm vi kiểm tra.

=== TYPECHECK ===
> frontend@0.0.0 typecheck
> tsc -b --noEmit

=== NPM RUN BUILD ===
> frontend@0.0.0 build
> tsc -b && vite build

✓ 2306 modules transformed.
dist/assets/AdminVouchersPage-DSHlC4TJ.js                          0.14 kB │ gzip:   0.13 kB
dist/assets/VouchersPage-CUCUK1Bf.js                               0.14 kB │ gzip:   0.15 kB

=== NPM RUN TEST:UNIT (VITEST) ===
 ✓ src/test/static-money-rules.test.ts (5 tests) 61ms
 ✓ src/test/dashboard.test.tsx (5 tests) 1039ms
 ✓ src/test/voucher.test.tsx (4 tests) 2247ms
 ✓ src/test/utilitiesFlow.test.tsx (16 tests) 19837ms

 Test Files  34 passed (34)
      Tests  282 passed (282)
   Duration  28.52s
```

---

## 5. Phần chưa làm (Đợt 4B) & Mô tả PR dự kiến

### Phần chưa làm (Đợt 4B)
- `FE-04`: `VoucherPickerModal` chọn/xem trước voucher ngay trên màn hình thanh toán.
- `FE-05`: Tích hợp chọn/áp `voucherCode` vào màn Checkout Utilities (Nạp ĐT, Hóa đơn) & Merchant QR (kèm quy ước sinh `Idempotency-Key` mới khi đổi/bỏ `voucherCode`).
- `FE-06`: Hiển thị thông tin voucher (giá gốc, giảm giá, mã áp dụng) trong Chi tiết giao dịch.

### Mô tả PR dự kiến (`nguyen -> main`)

```markdown
## FinVault Voucher — Frontend Đợt 4A (`FE-01`, `FE-02`, `FE-03`, `FE-07`, `FE-08`)

- **FE-01 & FE-08:** Xây dựng module `src/features/voucher/` (types, API client, TanStack Query hooks + `voucherKeys`, Zod schema không dùng `Number()` cho tiền) và map đầy đủ 8 mã lỗi `VOUCHER_*` trong `src/lib/apiResponse.ts`.
- **FE-02 & FE-03:** Tạo trang `/app/vouchers` (2 tab Săn Voucher & Kho Voucher của tôi, đủ 4 trạng thái UI, redirect `/vouchers -> /app/vouchers`, mục menu MainLayout) và banner `VoucherDashboardBanner` trên `WalletDashboard`.
- **FE-07:** Tạo trang quản trị `/admin/vouchers` (bảng thống kê chiến dịch, lọc/tìm kiếm, form tạo mới RHF + Zod, tạm dừng/kích hoạt lại có `ConfirmDialog`, mục menu AdminLayout).
- **Kiểm thử:** `check:pages` PASS, `typecheck` PASS, `build` PASS, `vitest run` **34/34 files (282/282 tests) PASS**.
```

# FinVault Week 5 acceptance

| mã ca | API/DOCKER/UNIT | Expo Go / emulator | kết quả | lỗi còn gặp |
|---|---|---|---|---|
| T17 | API profile read/validation | Lưu, sửa, force-stop/mở lại và đối chiếu hồ sơ | PASS-API + PASS-EXPO_GO | Không có |
| T18 | KYC submit/review, notification/socket; wallet API | KYC synthetic, Photo Picker, camera permission, refresh sau duyệt | PARTIAL | KYC API tier 1 nhưng Wallet API vẫn tier 0 và limits cũ |
| T24 | 20 mẫu latency; fresh ticket, reconnect, one-use ticket và cô lập notification qua Socket.IO | Inbox, unread/read-all, đổi tài khoản, offline/retry | PARTIAL | Notification xuất hiện nhưng thời gian toast không được đo |
| T25 | Topup, Idempotency-Key, PIN verify, confirm; Payment/order/discount; bills | Form nạp, xác nhận/kết quả, tra cứu hóa đơn | PARTIAL | Không có lỗi định dạng rõ cho phone sai; Wallet UI stale đến khi mở lại app |
| T26 | CUST22 timeout; provider reject, REFUND_REQUESTED → REFUNDED và đối chiếu số dư | Kết quả refund | PARTIAL | UI chỉ kịp hiển thị trạng thái cuối; không có ảnh trạng thái trung gian |
| T27 | Prisma generate; quick/full, USER deny, held conflict, canonical adjustment/replay | Không áp dụng | PARTIAL: API checks PASS, runner FAIL | A8 runner gửi referenceId sai format |
| T28 | API, DOCKER, Socket.IO | Không áp dụng | PASS-API | Không có |
| T29 | Revoke thiết bị khi socket mở; xác nhận socket disconnect và ticket bị chặn | Danh sách thiết bị, lỗi offline và revoke | PASS-API/SOCKET + PASS-EXPO_GO | API list vẫn trả bản ghi revoked với `revokedAt`; UI đã ẩn |

SHA `origin/main`: Backend `520cd01f7897`, Frontend `99b3b821f722`.

## Round 5 — Fix và chạy lại trên Backend main

- Backend main đã chạy: `bba3c92` (có `76ab0a1` là ancestor). Worktree riêng không đổi nhánh Backend gốc.
- Frontend implementation: commit `079de48` N05, commit `7fed6f7` N04; nhánh `nguyen` đã fast-forward `origin/main` lên `e64d420`.
- **T18 — PASS-API + PASS-EXPO_GO trên Backend main:** trước duyệt tier 0, daily 500.000đ, monthly 2.000.000đ; ngay sau duyệt, sau refresh và đăng nhập lại đều tier 1, daily 20.000.000đ, monthly 100.000.000đ. Expo Go hiển thị Cấp 1, trạng thái Đã xác thực, hạn mức tier 1 đúng.
- **T25 — PASS-EXPO_GO cho fix wallet refresh:** nhập `123456789` hiển thị thông báo “Số điện thoại không hợp lệ”; nhập `0901234567`, chọn 10.000đ, PIN, xác nhận thành công. Ngay sau kết quả success, tab Ví refresh trạng thái/sổ giao dịch mà không force-stop. Một thử nghiệm 200.000đ trước đó để lại hold 200.000đ trên account synthetic, nên số dư cuối không dùng làm bằng chứng clean 1.240.000đ; evidence ghi riêng giới hạn này.
- Công việc 200.000đ accidental không ảnh hưởng code; không ghi credential/PIN vào evidence.

Ảnh Round 5:
- [Wallet Tier 1](./screens/round5-02-t18-wallet-tier1.png)
- [KYC approved](./screens/round5-03-t18-kyc-approved.png)
- [Wallet trước nạp](./screens/round5-04-t25-wallet-before-topup.png)
- [Phone invalid](./screens/round5-05-t25-phone-invalid.png)
- [Phone valid](./screens/round5-06-t25-phone-valid.png)
- [Confirm 10.000đ](./screens/round5-07-t25-confirm-10k.png)
- [Topup success](./screens/round5-08-t25-topup-success.png)
- [Wallet sau topup](./screens/round5-09-t25-wallet-after-topup.png)

## Round 4 — Expo Go trên emulator

- Nhãn `EXPO_GO` là chạy trong Expo Go, không phải APK native. Không sửa mã nguồn dự án.
- Emulator `emulator-5554`, Android `17`; Gateway của stack cô lập ở cổng `59118`. Chrome trên emulator mở `http://10.0.2.2:59118/health` và hiển thị JSON `status: ok` (HTTP 200). Stack project `finvault-acceptance-6bb23d3675dc` chạy trong vòng nghiệm thu; đã dừng stack sau khi hoàn tất.
- Output kiểm tra:
  ```text
  > adb devices -l
  List of devices attached
  emulator-5554          device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64 device:emu64xa transport_id:4

  > adb shell getprop ro.build.version.release
  17

  > Chrome: http://10.0.2.2:59118/health
  10.0.2.2:59118/health present=True
  status present=True
  ok present=True
  > curl.exe -sS -o NUL -w "%{http_code}\n" http://127.0.0.1:59118/health
  200
  ```
- Revisions lúc nghiệm thu: Backend `5fbdaa0`, Frontend `5d8a8bf` (nhánh `nguyen`). Tài khoản và ảnh KYC synthetic; không lưu credential/token/PIN vào evidence.
- **T17 — PASS-API + PASS-EXPO_GO:** lưu hồ sơ, force-stop/mở lại Expo Go và xác nhận dữ liệu còn; API validation/read-back khớp. Ảnh: [home](./screens/round4-01-home.png), [trước sửa](./screens/round4-02-profile-before.png), [sau sửa](./screens/round4-03-profile-after.png), [sau mở lại](./screens/round4-04-profile-persisted.png).
- **T24 — PARTIAL:** notification synthetic, read-one/read-all, persistence, cô lập An/Bình và offline/retry đều được chạy trên app. Toast đã xuất hiện nhưng không ghi được số mili-giây từ lúc phát, nên chưa kết luận tiêu chí ≤3 giây. Ảnh: [trạng thái ban đầu](./screens/round4-05-notifications-before.png), [toast](./screens/round4-06-notification-toast.png), [đã đọc một](./screens/round4-07-notification-one-read.png), [đọc tất cả](./screens/round4-08-notification-read-all.png), [sau mở lại](./screens/round4-09-notification-persisted.png), [Bình không thấy notification của An](./screens/round4-10-binh-notifications-isolated.png), [offline](./screens/round4-11-binh-notification-offline.png), [retry online](./screens/round4-12-binh-notification-online-retry.png).
- **T25 — PARTIAL:** phone hợp lệ `0901234567` và `+84901234567`, sáu mệnh giá, topup `10.000đ`, PIN, double-tap tạo một order; Payment `10.000đ` bằng order amount và `discountAmount=300đ` hiển thị riêng. CUST11 không tìm thấy, CUST22 timeout, CUST23 lookup `33.000đ` kỳ `2026-10`. Với `123456789`, UI chặn tiếp tục nhưng không hiển thị thông báo định dạng rõ. Sau topup, số dư UI còn cũ cho đến khi force-stop/mở lại. Ảnh: [phone sai](./screens/round4-13-topup-invalid-phone.png), [thử lỗi phone](./screens/round4-14-topup-invalid-phone-error.png), [mệnh giá](./screens/round4-15-topup-valid-phone-denominations.png), [E.164](./screens/round4-16-topup-e164-phone.png), [confirm/discount](./screens/round4-17-topup-confirm-discount.png), [kết quả](./screens/round4-18-topup-result.png), [thành công](./screens/round4-19-topup-success.png), [CUST11](./screens/round4-20-bill-cust11-not-found.png), [CUST22](./screens/round4-21-bill-cust22-timeout.png), [CUST23](./screens/round4-22-bill-cust23-lookup.png), [wallet stale](./screens/round4-23-wallet-stale-after-topup.png).
- **T26 — PARTIAL:** API/DB ghi `PENDING_PAYMENT → PAID → PROVIDER_PENDING → REFUND_REQUESTED → REFUNDED`; debit/refund `10.000đ`, held cuối `0`, số dư trở lại `1.240.000đ`. UI chỉ hiển thị trạng thái refunded cuối; các trạng thái trung gian tồn tại khoảng `178 ms`, không chụp được riêng. Ảnh: [wallet trước refund](./screens/round4-24-wallet-refreshed-before-refund.png), [checkout từ chối](./screens/round4-25-provider-reject-checkout.png), [đã refund](./screens/round4-26-refunded-result.png), [wallet sau refund](./screens/round4-27-wallet-after-refunded.png).
- **T29 — PASS-API/SOCKET + PASS-EXPO_GO:** màn hình có thiết bị hiện tại và thiết bị WEB synthetic; revoke khi offline báo lỗi, khi online thiết bị biến mất khỏi UI. API list vẫn có record revoked nhưng `revokedAt` khác null. Socket disconnect/ticket bị chặn đã xác nhận ở Round 3 API/socket. Ảnh: [thiết bị hiện tại](./screens/round4-28-devices-self-only.png), [hai thiết bị](./screens/round4-29-devices-two.png), [xác nhận offline](./screens/round4-30-device-revoke-offline-rollback.png), [lỗi offline](./screens/round4-31-device-revoke-offline-error.png), [sau revoke online](./screens/round4-32-device-revoked-online.png).
- **T18 — PARTIAL:** Chi nộp KYC bằng hai PNG synthetic qua Photo Picker; Admin duyệt qua API; sau refresh app hiển thị `Đã xác thực`, `Cấp 1`. `/users/me/kyc` trả `APPROVED/tier 1`, nhưng `/wallets/me` vẫn trả `tier 0`, daily `500000.00`, monthly `2000000.00` sau khi đợi 60 giây và gọi lại Admin tier API; UI policy tier 1 không khớp limits của Wallet API. Camera permission bị revoke/từ chối và UI báo quyền camera đã bị từ chối; không chạy riêng thao tác hủy sau khi camera mở. Ảnh: [form](./screens/round4-33-chi-kyc-form.png), [Photo Picker](./screens/round4-34-kyc-picker-attempt.png), [ảnh synthetic chọn](./screens/round4-34-kyc-picker-selected.png), [ảnh mặt trước](./screens/round4-35-kyc-front-selected.png), [hai ảnh](./screens/round4-36-kyc-two-synthetic-images.png), [camera permission](./screens/round4-37-camera-denied.png), [trải nghiệm bị từ chối](./screens/round4-38-camera-denied-experience.png), [sẵn sàng nộp](./screens/round4-39-kyc-two-images-ready.png), [đang chờ duyệt](./screens/round4-40-kyc-pending-review.png), [sau Admin duyệt](./screens/round4-41-kyc-after-admin-review.png).
- Gateway screenshot: [Round 4 health](./screens/round4-00-gateway-health.png).

## Round 3 API/socket retest

- Stack cô lập `finvault-acceptance-899e74f69aa7` vẫn chạy ở lần kiểm tra cuối; Gateway, Wallet, Utilities, Payment và Notification health checks đều healthy, các container còn lại đều Up.
- T24: disconnect rồi reconnect bằng ticket mới thành công; dùng lại ticket trả `INVALID_GATEWAY_TOKEN`. Notification của user A chỉ đến socket A; notification của user B chỉ đến socket B.
- T25: tài khoản synthetic được nạp 50.000đ; topup 10.000đ đạt `SUCCESS`. Payment amount `10.000đ` bằng order amount `10.000đ`; `discountAmount=300đ` là trường riêng. Cùng Idempotency-Key trả lại cùng order (`replayed=true`).
- T26: bill `CUST22` trả HTTP 504 `PROVIDER_TIMEOUT`; nhà cung cấp từ chối topup synthetic, order đi qua `PROVIDER_PENDING`, `REFUND_REQUESTED`, `REFUNDED`. Ledger ghi số dư 50.000 → 40.000 → 30.000 → 40.000; số dư cuối 40.000đ, held 0đ.
- T27: Prisma Client đã đồng bộ. `a8-scenario.mjs` chạy đến bước adjustment nhưng trả HTTP 400 `INVALID_REFERENCE_ID`; API kiểm thử lại thủ công bằng `adjust-anomaly-1` đã pass quick/full, USER bị 403, ledger < held bị 409, adjustment/replay thành công, ledger giữ nguyên 6 entries và tổng số dư hệ thống bằng 0.
- T29: DELETE thiết bị trả 200 khi socket đang mở; socket nhận `io server disconnect`; ticket cho thiết bị đã thu hồi trả 403 `DEVICE_REVOKED`.
- `T18.log` và `T28.log` hiện có; các liên kết trong hai file kết quả đều trỏ đúng file.

## Expo Go / emulator — Round 3

Lịch sử: trạng thái `NOT_RUN` của Round 3 đã được thay bằng kết quả Round 4 ở trên.

- Đã chạy `adb devices -l`; kết quả chỉ có `List of devices attached`, không có emulator/device.
- Không có đích adb để mở Expo Go, đăng nhập từ credential trong `.cache`, chạy T17/T18/T24/T25/T26/T29 hoặc chụp ảnh Round 3. Các luồng UI được ghi `NOT_RUN` tại [NOT_RUN-round3.md](./screens/NOT_RUN-round3.md); không dùng ảnh Round 2 làm bằng chứng mới.
- Ảnh Round 2 vẫn được giữ nguyên trong `screens/` như evidence lịch sử.

## Emulator

- Thông tin sau đây là kết quả Round 2, không phải lần chạy UI Round 3:
- Android Studio đã cài qua winget: `Google.AndroidStudio 2026.2.2.11`.
- Hypervisor Platform: `Enabled`.
- AVD: `Pixel_7`, Android `17`.
- `adb devices`: `emulator-5554 device`; Expo Go tải bundle và hiển thị màn đăng nhập.
- Native `npx expo run:android` đã thử lại với NDK `27.1.12297006` và JDK 17; build dừng tại `:app:buildCMakeDebug[x86_64]`: `Filename longer than 260 characters` trong object `react-native-safe-area-context` của Ninja. Thử qua drive `X:` vẫn phát sinh đường dẫn tuyệt đối `D_/HOCTAP/...`.
- Expo Go manifest tạm dùng `EXPO_PUBLIC_START_MODE=auth`, `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:64153/api`, `EXPO_PUBLIC_USE_MOCK=false`. Đây là phiên Expo Go, không phải APK native.
- Các biến trên chỉ được đặt trong process chạy Expo; không sửa `.env.local` hay commit cấu hình. Manifest Android prebuild có `android:usesCleartextTraffic="true"`; emulator mở được Gateway health qua HTTP nên không bị chặn cleartext trong cấu hình app này.
- Gateway `/health` từ emulator đã xác nhận HTTP 200 tại `http://10.0.2.2:64153/health`; stack Docker cô lập hiện healthy. Docker Desktop từng dừng giữa lượt và stack gián đoạn, sau đó đã khởi động lại; không khẳng định stack liên tục chạy trong toàn bộ lượt.
- Ảnh gateway: [gateway-health.png](./screens/gateway-health.png). Ảnh màn login Expo Go vòng 2: [week5-emulator-login.png](./screens/week5-emulator-login.png).

## Synthetic seed

- Lệnh đã chạy: `node tests/acceptance/demo-seed.mjs fresh` (Backend), thành công.
- Số dư synthetic được seed: An `1,250,000đ`, Bình `300,000đ`, Chi `100,000đ`; không dùng tài khoản hoặc tiền thật.
- Round 3 tạo tài khoản synthetic riêng qua API và nạp 50.000đ bằng admin credit để kiểm tra topup/refund; không ghi credential/token vào evidence.
- Run manifest/credentials của stack nằm trong `.cache` bị ignore, không chép vào evidence.

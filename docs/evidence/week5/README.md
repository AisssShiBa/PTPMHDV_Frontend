# FinVault Week 5 acceptance

| mã ca | API/DOCKER/UNIT | Expo Go / emulator | kết quả | lỗi còn gặp |
|---|---|---|---|---|
| T17 | API profile read/validation và evidence vòng trước | Lưu/mở lại hồ sơ | PARTIAL | Round 3 không có emulator gắn qua adb |
| T18 | API KYC/duyệt/notification/socket từ evidence vòng trước | KYC mobile, camera, hủy và gửi lại | PARTIAL | Round 3 không có emulator gắn qua adb |
| T24 | 20 mẫu latency; fresh ticket, reconnect, one-use ticket và cô lập notification qua Socket.IO | Màn Thông báo | PASS-API/SOCKET; UI NOT_RUN | Không có |
| T25 | Tạo topup, replay Idempotency-Key, PIN verify, confirm; so Payment/order/discount | Form và màn kết quả | PASS-API; UI NOT_RUN | Không có |
| T26 | CUST22 timeout; provider reject, REFUND_REQUESTED → REFUNDED và đối chiếu số dư | Màn kết quả/refund | PASS-API; UI NOT_RUN | Không có |
| T27 | Prisma generate; quick/full, USER deny, held conflict, canonical adjustment/replay | Không áp dụng | PARTIAL: API checks PASS, runner FAIL | A8 runner gửi referenceId sai format |
| T28 | API, DOCKER, Socket.IO | Không áp dụng | PASS-API | Không có |
| T29 | Revoke thiết bị khi socket mở; xác nhận socket disconnect và ticket bị chặn | Màn Thiết bị | PASS-API/SOCKET; UI NOT_RUN | Không có |

SHA `origin/main`: Backend `520cd01f7897`, Frontend `99b3b821f722`.

## Round 3 API/socket retest

- Stack cô lập `finvault-acceptance-899e74f69aa7` vẫn chạy ở lần kiểm tra cuối; Gateway, Wallet, Utilities, Payment và Notification health checks đều healthy, các container còn lại đều Up.
- T24: disconnect rồi reconnect bằng ticket mới thành công; dùng lại ticket trả `INVALID_GATEWAY_TOKEN`. Notification của user A chỉ đến socket A; notification của user B chỉ đến socket B.
- T25: tài khoản synthetic được nạp 50.000đ; topup 10.000đ đạt `SUCCESS`. Payment amount `10.000đ` bằng order amount `10.000đ`; `discountAmount=300đ` là trường riêng. Cùng Idempotency-Key trả lại cùng order (`replayed=true`).
- T26: bill `CUST22` trả HTTP 504 `PROVIDER_TIMEOUT`; nhà cung cấp từ chối topup synthetic, order đi qua `PROVIDER_PENDING`, `REFUND_REQUESTED`, `REFUNDED`. Ledger ghi số dư 50.000 → 40.000 → 30.000 → 40.000; số dư cuối 40.000đ, held 0đ.
- T27: Prisma Client đã đồng bộ. `a8-scenario.mjs` chạy đến bước adjustment nhưng trả HTTP 400 `INVALID_REFERENCE_ID`; API kiểm thử lại thủ công bằng `adjust-anomaly-1` đã pass quick/full, USER bị 403, ledger < held bị 409, adjustment/replay thành công, ledger giữ nguyên 6 entries và tổng số dư hệ thống bằng 0.
- T29: DELETE thiết bị trả 200 khi socket đang mở; socket nhận `io server disconnect`; ticket cho thiết bị đã thu hồi trả 403 `DEVICE_REVOKED`.
- `T18.log` và `T28.log` hiện có; các liên kết trong hai file kết quả đều trỏ đúng file.

## Expo Go / emulator — Round 3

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

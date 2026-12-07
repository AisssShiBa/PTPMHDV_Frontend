# FinVault Week 5 acceptance

| mã ca | đã chạy (API/DOCKER/UNIT) | NOT_RUN (cần điện thoại) | kết quả | lỗi còn gặp |
|---|---|---|---|---|
| T17 | API profile read/validation; Expo Go login screen | Lưu/mở lại profile khi đăng nhập | PARTIAL | Native build lỗi Ninja: tên file object vượt 260 ký tự |
| T18 | API KYC/duyệt/notification/socket từ evidence vòng trước; đọc KYC live | Camera/hủy/file hỏng/mobile sau duyệt | PARTIAL | Native build lỗi Ninja; vòng này account seed đã APPROVED |
| T24 | 20 mẫu notification latency; replay/dedup N09 | Màn thông báo điện thoại | PASS (latency) / UI NOT_RUN | Không có; phép đo không bao gồm payment HTTP/Outbox |
| T25 | API: phone/amount validation, bill lookup; tạo topup synthetic `201 PENDING_PAYMENT` | Hai form Android/PIN, xác nhận payment | PARTIAL | Native build lỗi Ninja; chưa xác nhận payment/provider |
| T26 | UNIT mobile 9/9; API bill lookup/provider sandbox từ evidence trước | Android màn kết quả/refund | PARTIAL | Chưa confirm payment nên chưa tới nhánh provider/refund |
| T27 | Thử A8 trên run cô lập; reset dừng ở bước đầu | Không áp dụng | BLOCKED | Prisma client runtime enum khác schema: `Expected SystemWalletCode` với `SETTLEMENT` |
| T28 | API, DOCKER, Socket.IO | Không áp dụng | PASS-API | Không có |
| T29 | API 10/11 devices, invalid/cross-user/pushToken từ evidence trước | Màn thiết bị/socket revoke trên app đã đăng nhập | PARTIAL | Native build lỗi Ninja; vòng này chưa đăng nhập app |

SHA `origin/main`: Backend `520cd01f7897`, Frontend `99b3b821f722`.

## Emulator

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
- Run manifest/credentials của stack nằm trong `.cache` bị ignore, không chép vào evidence.

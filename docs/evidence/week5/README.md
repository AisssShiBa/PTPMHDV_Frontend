# FinVault Week 5 acceptance

| mã ca | đã chạy (API/DOCKER/UNIT) | NOT_RUN (cần điện thoại) | kết quả | lỗi còn gặp |
|---|---|---|---|---|
| T17 | API profile; emulator login UI | Mobile lưu/mở lại profile | PARTIAL | App emulator báo không thể kết nối máy chủ |
| T18 | API, DOCKER, Socket.IO | Camera/hủy/file hỏng/mobile UI | PARTIAL | Tier đã đúng `1`; native build bị chặn NDK |
| T24 | Replay/dedup N09, socket unit một phần | Màn thông báo điện thoại | BLOCKED | Chưa đủ 20 mẫu latency |
| T25 | API validation/lookup sandbox | Hai form Android/PIN/payment | PARTIAL | Topup hợp lệ bị thiếu số dư |
| T26 | UNIT mobile 9/9; API bill/provider sandbox | Android màn kết quả/refund | PARTIAL | Không tạo được order live vì insufficient balance |
| T27 | Không live reconciliation | Không áp dụng | BLOCKED | Thiếu setup reconciliation live |
| T28 | API, DOCKER, Socket.IO | Không áp dụng | PASS-API | Không có |
| T29 | API 10/11 devices, invalid/cross-user/pushToken | Màn thiết bị/socket revoke mobile | PARTIAL | Native app bị chặn NDK |

SHA `origin/main`: Backend `520cd01f7897`, Frontend `99b3b821f722`.

## Emulator

- Android Studio đã cài qua winget: `Google.AndroidStudio 2026.2.2.11`.
- Hypervisor Platform: `Enabled`; không yêu cầu khởi động lại thêm.
- AVD: `Pixel_7`, Android `17`.
- `adb devices`: `emulator-5554 device`.
- Expo Go đã cài trên emulator; Metro bundle `apps/mobile/index.ts` thành công.
- Focus hiện tại: `host.exp.exponent/host.exp.exponent.experience.ExperienceActivity`.
- Ảnh màn hình: [login.png](./login.png).
- Cấu hình mobile tạm không commit: `EXPO_PUBLIC_START_MODE=auth`, `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api`, `EXPO_PUBLIC_USE_MOCK=false`.

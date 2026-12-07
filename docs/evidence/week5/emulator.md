# Android emulator setup

## Bước 0

- RAM: `16,022 MB`.
- C còn trống: `40.73 GB`.
- winget: `v1.29.380`.
- Node: `v24.21.0`.
- npm: `11.19.0`.
- `adb`/Java chưa có trong PATH ban đầu.
- Android SDK chưa tồn tại ban đầu.
- CIM ban đầu báo `VirtualizationFirmwareEnabled=False`; Windows sau đó phát hiện hypervisor.

## Virtualization

- Người dùng đã bật Intel VT-x trong BIOS và khởi động lại.
- Hypervisor Platform sau kiểm tra bằng quyền Administrator:

```text
STATE=Enabled
RESTART_REQUIRED=false
```

## Android Studio

- `winget search "Android Studio"`: tìm thấy `Google.AndroidStudio`.
- Cài bằng winget: thành công, phiên bản `2026.2.2.11`.
- Setup Wizard chọn Standard hoàn tất.
- SDK đã tạo tại `%LOCALAPPDATA%\Android\Sdk`.
- Emulator: `emulator.exe` tồn tại.
- Platform-tools: `adb.exe` tồn tại.
- Native build `npx expo run:android` dừng do NDK `27.1.12297006` thiếu `source.properties`; app Expo Go đã thử mở đúng auth nhưng báo không thể kết nối Gateway.

## AVD

- AVD đã tạo trong Android Studio: `Pixel_7`.
- Emulator output:

```text
Medium_Phone_API_37.0
Pixel_7
```

Khởi động `Pixel_7`, đợi boot:

```text
List of devices attached
emulator-5554	device

BOOT_COMPLETED=1
17
```

## Expo mobile

- `npm ci`: thành công.
- `.env.local` tạm:
  - `EXPO_PUBLIC_START_MODE=auth`
  - `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api`
  - `EXPO_PUBLIC_USE_MOCK=false`
- Expo start:

```text
env: load .env.local
Starting Metro Bundler
Opening exp://192.168.1.72:8081 on Pixel_7
- Fetching Expo Go
- Installing Expo Go on Pixel_7
Android Bundled 15693ms apps\mobile\index.ts (3498 modules)
Android Bundled 547ms apps\mobile\src\lib\api.ts (733 modules)
```

- Expo Go package: `host.exp.exponent`.
- Focus: `host.exp.exponent/host.exp.exponent.experience.ExperienceActivity`.
- Ảnh: [login.png](./login.png).

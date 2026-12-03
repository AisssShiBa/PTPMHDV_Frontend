# FinVault Mobile

Ứng dụng React Native / Expo SDK 58. Android là nền tảng nghiệm thu; iPhone có thể dùng Expo Go tương thích để xem và thử giao diện. Web và mobile gọi cùng Gateway/backend, không có backend riêng cho mobile.

Khi nhận việc nối API, bắt đầu từ [bảng đối chiếu Stitch theo từng màn](#đối-chiếu-stitch-theo-từng-màn) để mở đúng giao diện và tìm đúng component.

## Bản nền trưởng nhóm đang chốt

Các quyết định của Đạt: bốn tab **Ví / Lịch sử / Quét / Tôi**; thông báo mở từ trang Ví; Stitch v2 là nguồn bố cục và nội dung được sửa theo contract thực tế. Đạt quản lý nền chung. Hữu nhận QR thanh toán mobile; Khoa tiếp tục sở hữu backend thanh toán; QR login Web thuộc nghiệp vụ Auth của Đạt.

| Phần | Trạng thái hiện tại |
|---|---|
| Cấu trúc tám feature, kiểu dữ liệu mẫu và component chung | Đã có |
| Điều hướng native bốn tab, stack màn con, quay lại | Đã ghép, cần nghiệm thu trên thiết bị |
| Chế độ dựng UI tách khỏi auth thật | Đã có; mặc định phát triển dùng mẫu, production luôn auth |
| Menu 25 khung, xem trạng thái và đường đi mẫu | Đã có |
| Bố cục riêng cho 27 màn/biến thể hiện có | Đã dựng; thiết bị là giao diện chờ contract |
| Khớp thiết kế trên điện thoại thật, font/icon và toàn bộ biến thể | Cần kiểm tra trực tiếp, chưa nghiệm thu hình ảnh |
| Dữ liệu form đồng bộ xuyên các bước tiền | Chưa hoàn tất; các bước đang hiển thị fixture riêng |
| Nghiệp vụ mobile/PIN/camera/KYC/VNPAY/realtime đầy đủ | Chưa nghiệm thu; không coi việc mở khung là PASS nghiệp vụ |

React Navigation quản lý tab và stack native. `ScreenChrome` chỉ định cạnh safe area đã được header/tab bar xử lý; không tự cộng thêm chiều cao thanh hệ thống trong từng feature. React và ReactDOM ở workspace root được cố định cùng `19.3.0`, phù hợp React của Expo SDK 58; cài dependency rồi phải kiểm tra lại cả Web và mobile.

## Chạy ứng dụng

Cài dependency từ `Frontend` bằng `npm ci` nếu chưa cài. Chạy `npm run dev:mobile` từ đó, hoặc chạy trong `apps/mobile`:

```powershell
npx expo start --go
```

Giữ terminal chạy và quét mã QR bằng Expo Go. Nếu thiết bị không truy cập Metro qua LAN, có thể thêm `--tunnel` theo cấu hình Expo của bạn. Tunnel chỉ phục vụ mã ứng dụng. Điện thoại vẫn cần truy cập Gateway để dùng phần đăng nhập và API thật.

Trong bản phát triển, app mặc định mở giao diện mẫu bốn tab. Vào **Tôi → nhấn giữ “Mô phỏng” → Thử đăng nhập thật** để kiểm tra auth hiện có. Ở chế độ mẫu, `useAuthSession` không được mount nên không tự khôi phục/gọi backend chỉ để xem UI.

Có thể copy `apps/mobile/.env.example` thành `.env.local` (không ghi đè file riêng đã có). Đặt `EXPO_PUBLIC_START_MODE=auth` để khởi động thẳng luồng xác thực; `preview` để dựng UI. Biến này chỉ ảnh hưởng bản phát triển: production luôn vào luồng auth, không có đường mở ví mẫu để bỏ qua xác thực.

Cấu hình địa chỉ API tại `apps/mobile/.env.local` (thay IP/cổng bằng Gateway thực tế):

```dotenv
EXPO_PUBLIC_START_MODE=auth
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3000/api
EXPO_PUBLIC_USE_MOCK=false
```

Địa chỉ mặc định trong code là `http://10.0.2.2:3000/api`, chỉ phù hợp Android Emulator. Điện thoại thật phải dùng IP LAN hoặc URL backend mà điện thoại truy cập được; iOS simulator cần cấu hình riêng. Không đặt secret trong `EXPO_PUBLIC_*`.

`npm run mock` ở `Frontend` chạy Prism. `EXPO_PUBLIC_USE_MOCK=true` chọn cổng 4010 khi chưa đặt URL riêng; đây là API giả, không phải chế độ giao diện offline. Cấu hình HTTP phát triển nằm ở `app.config.ts`; production tắt cleartext.

### Camera, chọn ảnh và mở trang thanh toán

- Expo SDK 58 dùng `expo-camera` cho quét QR và `expo-image-picker` cho chụp/chọn ảnh KYC. `app.config.ts` cấu hình lời nhắc camera/thư viện ảnh bằng tiếng Việt. Các luồng này không xin micro. Android thật cần được kiểm cả khi cấp và từ chối quyền trong màn của Hữu.
- Mở URL thanh toán do backend trả bằng `Linking.openURL` của React Native. Khi app trở lại foreground, feature Funding tra trạng thái theo ID đơn. Nếu dùng deep link, chốt URL return theo C10 trước khi nối. Return chỉ kích hoạt tra cứu, còn backend quyết định trạng thái nạp.
- Sau khi cập nhật dependency từ nhánh nhóm, chạy `npm ci` và `npm run typecheck --workspace @finvault/mobile` ở `Frontend`. Chạy `npx expo install --check` trong `apps/mobile`. Sau đó mở app trên Android để kiểm tab, Back, bàn phím, quyền camera/ảnh và quay lại app từ trình duyệt. iPhone dùng để kiểm bổ sung.

## Cấu trúc và nơi chỉnh sửa

### Xem toàn bộ khung feature trước khi nối API

Mở app bản phát triển để vào bốn tab; **Tôi → nhấn giữ “Mô phỏng” → Danh mục 25 khung** mở menu đủ tám feature. Từ luồng auth thật, nhấn giữ nhãn mô phỏng trên màn đăng nhập để quay lại bản mẫu. Đăng nhập/đăng ký thật vẫn ở luồng riêng hiện có.

Các màn giữ nhãn “Mô phỏng”; nút chính chỉ chạy callback của luồng fixture, không tạo giao dịch thật. Công cụ chọn loading/rỗng/lỗi và trạng thái nghiệp vụ nằm trong native modal riêng: nhấn giữ nhãn “Mô phỏng” ở header. Trên trang Quét, nhấn giữ tiêu đề FinVault Lens. Bảng PIN đang mở cần đóng trước khi mở công cụ ở header. Từ bảng công cụ có thể mở danh mục các màn. Không đưa bộ chọn kịch bản vào bố cục sản phẩm. Dữ liệu nhập ở RAM, PIN mẫu chỉ đếm lần chạm và không được truyền qua route.

| Feature | Khung đã có | Phần cần nối sau |
|---|---|---|
| `auth` | Đăng nhập/đăng ký; bàn phím tạo/đổi PIN và native modal xác thực; giao diện thiết bị chờ hỗ trợ | API PIN, trạng thái khóa và thời hạn; thiết bị chờ contract |
| `wallet` | Trang chủ ví, lịch sử, chi tiết | Số dư/hạn mức, ledger, phân trang |
| `payment` | Nhập chuyển tiền, báo giá, xác thực, kết quả | Tra cứu người nhận, quote/checkout/confirm, idempotency và tra cứu khi chưa rõ kết quả |
| `funding` | Nạp/kết quả nạp, rút/trạng thái rút | VNPAY/deep link/trạng thái, cash-out/PIN |
| `profile` | Hồ sơ, KYC | Hồ sơ hiện tại, ảnh native hai mặt, multipart, kết quả Admin duyệt |
| `notifications` | Danh sách mẫu; hook lấy số thông báo thật giữ riêng | Đọc/chưa đọc, realtime, phân trang; push chưa triển khai |
| `utilities` | Nạp điện thoại, hóa đơn, kết quả | Đơn hàng, lookup, thanh toán/PIN và trạng thái hoàn tiền |
| `qr` | Camera/quyền, xác nhận đăng nhập Web, xác nhận merchant | Camera thật, phân loại và xác minh payload; không tự coi QR merchant hợp lệ |

Mỗi feature mới có `types.ts`, `fixtures.ts`, `use<Feature>Preview.ts`, `<Feature>Screen.tsx`, `index.ts`. PIN nằm trong `auth` với các file tiền tố `pin`/`Pin`. Các hook preview hiện chỉ dùng fixture, không gọi HTTP và không dùng fixture làm phương án thay thế khi API thật lỗi. Chưa tạo adapter API rỗng hoặc endpoint phỏng đoán.

Các feature không còn render bằng `FeatureScaffold`. `PreviewLayout` cung cấp nhãn mẫu, điều hướng và trạng thái tải/lỗi/rỗng; từng feature dựng bố cục riêng. `PreviewResult` và `PreviewScenario` dùng chung phần chọn trạng thái minh họa. Form mẫu giữ dữ liệu nhập trong RAM; bước báo giá/PIN/kết quả mở fixture cố định, không phải báo giá cho dữ liệu vừa nhập. P2P dùng 60.000 ₫, QR merchant dùng 65.000 ₫, điện thoại thực trả 48.500 ₫, hóa đơn EVN dùng 352.000 ₫. Ngữ cảnh này được giữ khi qua PIN; không truyền PIN/token qua route.

Bàn phím `PinPad` chỉ lưu số lần chạm từ 0 đến 6, **không lưu các chữ số PIN**, không đối chiếu PIN cũ/mới hoặc tạo transaction token. Nút chính của các form có thể chuyển tới fixture kế tiếp; callback không gửi thanh toán hoặc xác thực thật. Một số tác vụ chưa nối vẫn khóa hoặc hiện hộp thoại thông báo mô phỏng. Bộ chọn kịch bản nằm riêng trong công cụ kiểm tra. KYC có ô ảnh/chụp/thư viện nhưng chưa xin quyền hoặc upload. QR có khung camera và xác nhận mẫu, chưa quét mã thật. Thiết bị không có danh sách phiên giả hay chức năng thu hồi phiên.

```text
App.tsx                         Provider gốc
src/app/AppRoot.tsx             Chọn chế độ; chỉ mount auth ở luồng thật
src/app/MobileNavigator.tsx     Bốn tab và adapter màn con
src/app/navigation.ts          Route params có kiểu, đường đi mẫu, cổng chế độ phát triển
src/lib/api.ts                 Một API client chung cho mobile
src/lib/sessionStore.ts        Access token trong RAM, refresh token trong SecureStore
src/lib/errors.ts              Thông báo lỗi tiếng Việt theo mã
src/theme/tokens.ts            Màu, chữ và kích thước
src/components/                Button, TextField, Screen
src/features/auth/
  types.ts                     Kiểu phiên và dữ liệu đăng nhập
  auth.api.ts                  Adapter các API auth đang có
  hooks/useAuthSession.ts      Khôi phục phiên, đăng nhập, đăng xuất
  SignInScreen.tsx             Giao diện đăng nhập, nhận callback
  RegisterScreen.tsx           Giao diện đăng ký, nhận callback
  registration.ts             Kiểu dữ liệu và kiểm tra form đăng ký
  index.ts                    Export công khai của feature
src/features/notifications/
  index.ts                    Hook số thông báo thật và export khung danh sách mẫu
src/features/wallet/           Ví, ledger, chi tiết
src/features/payment/          P2P, xác nhận, kết quả
src/features/funding/          Nạp/rút
src/features/profile/          Hồ sơ/KYC
src/features/utilities/        Điện thoại/hóa đơn
src/features/qr/               Quét/xác nhận QR
src/app/FeaturePreview.tsx     Menu xem 25 khung trong bản phát triển
src/components/PreviewLayout.tsx    Khung trình bày, trạng thái và các control mẫu
src/components/PreviewResult.tsx    Biên nhận với các biến thể kết quả mẫu
src/components/PreviewScenario.tsx  Chọn các kịch bản giao diện mẫu
src/features/auth/PinPad.tsx        Bàn phím PIN mẫu; chỉ đếm lần chạm
src/lib/featureScaffold.ts     Kiểu màn mẫu, trạng thái và draft cục bộ
src/lib/money.ts               Nhóm chữ số VND trực tiếp từ chuỗi, không ép sang số
```

`useAuthSession` chỉ được mount một lần trong phần `AuthenticatedApp` của `AppRoot`, không mount trong bản mẫu. Feature mới lấy dữ liệu qua hook và adapter API riêng, sử dụng `api` từ `src/lib/api.ts`; không tự tạo Axios client hoặc quản lý token lần nữa. Import feature khác qua `index.ts`, không import sâu vào file nội bộ.

Khi feature lớn lên mới tách `api/`, `hooks/`, `screens/`, `components/`, `types/`, `fixtures/` theo nhu cầu; không tạo các thư mục hoặc file trống để đủ mẫu. Giao diện nhận dữ liệu/callback từ hook; API adapter dùng client chung. Các số tiền trong feature ví/thanh toán phải là chuỗi, không tính bằng số thực.

## Contract hiện dùng

- Đăng ký: `POST /auth/signup`; gửi `email`, `username`, `firstName`, `lastName`, `password`. Xác nhận mật khẩu chỉ dùng tại giao diện. Mật khẩu 6–128 ký tự; đăng ký thành công chưa tạo phiên đăng nhập.
- Đăng nhập: `POST /auth/signin`; gửi `username`, `password`. Client chung gắn nền tảng mobile.
- Khôi phục: `POST /auth/refresh`; client chung gửi refresh token và nhận token xoay vòng.
- Đăng xuất: `POST /auth/signout`; dùng hành vi hiện có của client chung. Việc tách cấu trúc này chưa thay đổi contract logout.
- Số thông báo chưa đọc: `GET /notifications/me` qua client chung.

Token không đi qua props màn hình. Thao tác SecureStore được xếp hàng để lần lưu cũ không ghi lại token sau lần xóa. Chỉ hiện phiên đăng nhập sau khi lưu refresh token thành công. Không log, đưa token vào fixture hoặc lưu mật khẩu/PIN vào thiết bị.

## Bàn giao nối backend

### Chủ sở hữu và phạm vi file đã chốt

| Người | Phạm vi mobile | Điều kiện hoàn thành phần nhận |
|---|---|---|
| Đạt | `src/app/`, `src/components/`, `src/lib/`, `src/theme/`, cấu hình, auth/PIN/QR login và README | Chốt route/callback, nền chạy được, auth/PIN đúng contract, ghép các PR và kiểm thử chung |
| Khoa | `src/features/wallet/`, `src/features/payment/` | Ví/ledger/hạn mức, P2P/PIN/kết quả; chống trùng và tra cứu khi kết quả chưa rõ |
| Hữu | `src/features/profile/`, `src/features/funding/`, `src/features/qr/` cho quét và QR thanh toán | Hồ sơ/KYC, nạp/rút, QR merchant; dùng API payment của Khoa và Auth của Đạt, không sao chép logic backend |
| Nguyên | `src/features/notifications/`, `src/features/utilities/` | Danh sách/đọc/realtime, tiện ích/PIN/trạng thái hoàn tiền |

QR login: Hữu phân loại mã và chuyển tới interface Auth do Đạt cung cấp; không tự triển khai xác thực Web trong API merchant. Màn `qr/login-confirm` có bố cục xác nhận và các trạng thái mẫu, chưa gọi API Auth. Phân công này ghi nhận quyết định mới của Đạt cho mobile, không tự đổi owner backend trong tài liệu kỹ thuật.

### Đối chiếu Stitch theo từng màn

**Bản tham chiếu giao diện là commit `7c7badc`.** Mỗi người tiếp tục dùng nhánh đang làm. Nếu nhánh chưa có thư mục `apps/mobile` hoặc thiếu danh mục preview, cập nhật từ nhánh tích hợp đã chứa bộ khung trước khi nối API.

Mở `index.html` trong bộ `FinVault_Mobile_Stitch_Sua_Lai_20261129.zip` do Đạt chia sẻ riêng. Dùng cột **STITCH GỐC** để đối chiếu bố cục và cột **SAU SỬA — RENDER CODE** để nhận ra khung Mobile đã bàn giao. Tên ảnh `stitch/NN.png` trong bảng tính từ thư mục chứa `index.html`. Một ảnh Stitch có thể chứa nhiều biến thể và được dùng cho nhiều mục.

| Người | Màn trong bộ đối chiếu | Ảnh Stitch gốc | Component khung tại `7c7badc` |
|---|---|---|---|
| Khoa | 03. Trang chủ Ví | `stitch/33.png` | `wallet/WalletScreen.tsx` |
| Khoa | 04. Lịch sử giao dịch | `stitch/17.png` | `wallet/WalletHistory.tsx` |
| Khoa | 05. Chi tiết giao dịch | `stitch/18.png` | `wallet/WalletTransactionDetail.tsx` |
| Khoa | 06. Chuyển tiền — nhập thông tin | `stitch/26.png` | `payment/PaymentScreen.tsx` |
| Khoa | 07. Báo giá chuyển tiền | `stitch/13.png` | `payment/PaymentScreen.tsx` |
| Khoa | 08. Xác nhận chuyển tiền | `stitch/13.png` | `payment/PaymentScreen.tsx` |
| Khoa | 09. Kết quả chuyển tiền | `stitch/14.png` | `payment/PaymentScreen.tsx` |
| Hữu | 10. Nạp tiền VNPAY | `stitch/27.png` | `funding/FundingScreen.tsx` |
| Hữu | 11. Kết quả nạp tiền | `stitch/15.png` | `funding/FundingScreen.tsx` |
| Hữu | 12. Rút tiền | `stitch/28.png` | `funding/FundingScreen.tsx` |
| Hữu | 13. Trạng thái rút tiền | `stitch/29.png` | `funding/FundingScreen.tsx` |
| Hữu | 14. Tôi — Hồ sơ | `stitch/31.png` | `profile/ProfileScreen.tsx` |
| Hữu | 15. Xác minh KYC | `stitch/34.png` | `profile/ProfileScreen.tsx` |
| Hữu | 20. Quét QR | `stitch/32.png` | `qr/QrScreen.tsx` |
| Hữu | 21. Quyền camera | `stitch/32.png` | `qr/QrScreen.tsx` |
| Hữu | 22. Xác nhận đăng nhập Web | `stitch/23.png` | `qr/QrScreen.tsx` |
| Hữu | 23. Xác nhận thanh toán QR | `stitch/25.png` | `qr/QrScreen.tsx` |
| Nguyên | 16. Thông báo | `stitch/19.png` | `notifications/NotificationsScreen.tsx` |
| Nguyên | 17. Nạp điện thoại | `stitch/16.png` | `utilities/UtilitiesScreen.tsx` |
| Nguyên | 18. Hóa đơn | `stitch/30.png` | `utilities/UtilitiesScreen.tsx` |
| Nguyên | 19. Kết quả tiện ích | `stitch/16.png` | `utilities/UtilitiesScreen.tsx` |
| Đạt | 01. Đăng nhập | `stitch/04.png` | `auth/SignInScreen.tsx` |
| Đạt | 02. Đăng ký | `stitch/10.png` | `auth/RegisterScreen.tsx` |
| Đạt | 24. Tạo PIN | `stitch/11.png` | `auth/PinScreen.tsx` |
| Đạt | 25. Đổi PIN | `stitch/11.png` | `auth/PinScreen.tsx` |
| Đạt | 26. Bảng nhập PIN dùng chung | `stitch/12.png` | `auth/PinScreen.tsx` |
| Đạt ghép màn, Nguyên nối dữ liệu | 27. Thiết bị đã đăng nhập | `stitch/20.png` | `auth/PinScreen.tsx` |

Các component trong bảng nằm dưới `src/features/`. Nếu cần mở bản gốc trên một nhánh đã đổi component, dùng `git show 7c7badc:apps/mobile/src/features/<đường-dẫn-trong-bảng>`.

**Cách làm cho mỗi màn**

1. Đặt `EXPO_PUBLIC_START_MODE=preview` trong `apps/mobile/.env.local`. Khởi động lại Expo từ `apps/mobile` bằng `npx expo start --go`. Vào **Tôi → nhấn giữ “Mô phỏng” → Danh mục 25 khung**, rồi chọn màn tương ứng. Đăng nhập và đăng ký nằm ở luồng Auth.
2. Xác định **component đang vẽ màn**, **hook/adapter cung cấp dữ liệu** và **route sẽ mở màn sau đăng nhập**. Giữ bố cục, font, icon, khoảng cách và vị trí nút đã bàn giao. Dùng [token Mobile](src/theme/tokens.ts) cho màu, cỡ chữ, bo góc và khoảng cách. Đưa dữ liệu thật, trạng thái tải/rỗng/lỗi và callback vào khung hiện có. Nếu API buộc thay đổi bố cục hoặc thao tác, ghi lý do trong PR.
3. Chuyển `EXPO_PUBLIC_START_MODE=auth`, đặt `EXPO_PUBLIC_USE_MOCK=false` và dùng URL Gateway truy cập được từ thiết bị. Khởi động lại Expo, đăng nhập và mở màn qua đường đi thật. Đối chiếu với ảnh cùng tên, kiểm tra dữ liệu đúng tài khoản và phản hồi khi API lỗi. Ví dụ, **tab Ví khi đã đăng nhập phải hiện bố cục 03 và số dư thật của tài khoản**.
4. Trong PR, ghi tên hoặc số màn, component, route, dữ liệu đã kiểm và phần còn chờ ghép. Nếu route thật chưa mở được màn, ghi rõ route đang chờ Đạt tích hợp. Kết quả xem preview chỉ xác nhận phần bố cục.

**Prompt cho AI**

> Đọc `apps/mobile/README.md`, mục **Đối chiếu Stitch theo từng màn** và gói việc của [tên]. Làm màn [số và tên], dùng ảnh Stitch đính kèm và commit `7c7badc` để đối chiếu. Chỉ ra component, hook/adapter và route trước khi sửa. Giữ bố cục và dùng `src/theme/tokens.ts`, sau đó gắn dữ liệu thật, trạng thái tải/rỗng/lỗi và callback vào khung hiện có. Kiểm tra màn mở từ luồng Auth và ghi rõ trong PR những route còn chờ ghép.

### Bản nền được bàn giao và giới hạn nghiệm thu

Đạt đã kiểm tra và chấp nhận giao diện sau lượt sửa theo Stitch. Đây là mốc **bàn giao khung UI**, chưa phải hoàn thành kết nối backend mobile. Mốc nhận việc là commit bàn giao khung Stitch kèm README này; Đạt gửi đúng mã commit cho nhóm trước khi tách nhánh. Mỗi thành viên đối chiếu mã đó thay vì mặc định HEAD mới nhất luôn là bản nền. Không dùng ngày trong tên thư mục ảnh thay cho mã commit.

Các đường dẫn dưới đây tính từ `apps/mobile/`, trừ khi ghi rõ từ `Frontend/`. Phạm vi giao việc là mobile dùng chung backend hiện có; không yêu cầu viết lại service của thành viên khác. Tám feature đã có khung, nhưng nguồn dữ liệu của các hook `use*Preview` vẫn là fixture. Auth đăng nhập/đăng ký/khôi phục có adapter thật; nhánh sau đăng nhập trong `AppRoot.tsx` hiện vẫn là màn chào, chưa ghép bốn tab với dữ liệu thật. Android, camera, KYC upload, giao dịch và VNPAY trên điện thoại chưa được nghiệm thu.

### Gói việc 1 — Đạt: nền chung, phiên đăng nhập và PIN

- **File chính:** `src/app/AppRoot.tsx`, `src/app/MobileNavigator.tsx`, `src/app/navigation.ts`; `src/features/auth/auth.api.ts`, `hooks/useAuthSession.ts`, `types.ts`, `registration.ts`, `SignInScreen.tsx`, `RegisterScreen.tsx`, `pin.types.ts`, `usePinPreview.ts`, `PinPad.tsx`, `PinScreen.tsx`, `index.ts`. Fixture PIN nằm trong `pin.fixtures.ts`.
- **Cần làm:** ghép điều hướng sau xác thực với nguồn dữ liệu thật; xử lý khởi động/khôi phục/hết phiên/đăng xuất; thống nhất interface PIN dùng chung cho P2P, rút, tiện ích và QR. Giữ đường xem mẫu riêng, không dùng fixture khi API thật lỗi. Quản lý thiết bị đang chờ contract, chưa nhận là chức năng đã có.
- **Điểm thiếu bắt buộc:** `PinPad` chỉ đếm sáu lần chạm và gọi `onContinue(): void`, không thu sáu chữ số. Đạt phải thiết kế việc nhập, gửi và xóa PIN trong bộ nhớ, cùng callback trả kết quả xác thực cho luồng gọi. Không để mỗi feature tự làm bàn phím PIN. Không đưa PIN/transaction token vào route, log hoặc storage.
- **Model/callback cần chốt trước:** trạng thái phiên; giao dịch cần xác thực gồm ID, số tiền dạng chuỗi và loại luồng; thành công/thất bại/hủy PIN. `PinOrigin` hiện có `payment`, `cashout`, `telco`, `bill`, `qr`; đây là ngữ cảnh UI, không thay thế ID giao dịch. Thay đổi interface phải được cập nhật tại các bên gọi trong cùng PR tích hợp.
- **QR login:** Đạt cung cấp adapter và kiểu dữ liệu Auth công khai; Hữu nối vào màn QR. Đạt không đồng thời sửa `QrScreen.tsx` với Hữu.
- **Ca nhận việc:** đăng nhập sai/đúng; đăng ký lỗi/thành công rồi đăng nhập; mở lại app khôi phục phiên; refresh thất bại đưa về đăng nhập; logout rồi mở lại không khôi phục phiên. Kiểm tra riêng việc thu hồi refresh token ở server. PIN thiếu/sai/bị khóa/hết khóa/đúng/hủy phải có hành vi rõ; không xác nhận tiền bằng callback mẫu.

### Gói việc 2 — Khoa: ví, lịch sử và P2P

- **File chính:** `src/features/wallet/{types.ts,fixtures.ts,useWalletPreview.ts,WalletScreen.tsx,WalletHistory.tsx,WalletTransactionDetail.tsx,index.ts}`; `src/features/payment/{types.ts,fixtures.ts,usePaymentPreview.ts,PaymentScreen.tsx,index.ts}`. Adapter/schema/query mới đặt trong hai feature này khi thực sự cần.
- **Cần làm:** lấy ví và ledger; phân trang/lọc/chi tiết theo `recordId`; tra người nhận; báo giá; tạo checkout có idempotency; gọi PIN chung của Đạt; xác nhận và tra cứu trạng thái giao dịch. Refresh số dư/lịch sử sau kết quả xác nhận từ backend.
- **Model giữ ổn định:** `useWalletPreview(view, recordId?)` trả model có `history`, `detail`, `ui` và trạng thái; `usePaymentPreview(view, origin?)` trả model có `ui`. `origin: 'merchant'` hiện chỉ chọn biên lai mẫu. `history.onQueryChange/onFilterChange/onResetFilters/onRefresh` và `detail.onRetry` là điểm nối hiện có; bổ sung phân trang theo response thật, không để `hasMore` cố định như fixture.
- **Cần phối hợp:** form hiện giữ draft cục bộ; phải chốt callback gửi người nhận/số tiền/nội dung và nơi giữ checkout ID với Đạt trước khi nối PIN. Đề xuất contract thanh toán merchant cho Hữu; không tự sửa màn quét. `nextPreviewStep` không chuyển dữ liệu giao dịch thật.
- **Ca nhận việc:** đúng ví của người đăng nhập; ID ledger không tồn tại hiển thị rỗng; trang tiếp theo không lặp dòng; không dùng số dư hiện tại thay `balanceAfter`. Người nhận sai/chính mình, số tiền sai, thiếu tiền, vượt hạn mức, PIN sai, bấm hai lần và timeout phải có kết quả đúng. Timeout chưa rõ kết quả phải tra theo ID, không tạo khoản mới hoặc báo thành công giả.
- **Lưu ý:** ledger là bút toán đã ghi sổ, không tự suy ra danh sách giao dịch đang chờ. Nếu cần bộ lọc chờ xử lý, đối chiếu API đơn thanh toán riêng. Không tự thêm phí/kênh/hoàn tiền từ thông tin ledger không có.

### Gói việc 3 — Hữu: hồ sơ, KYC, nạp/rút và QR

- **File chính:** `src/features/profile/{types.ts,fixtures.ts,useProfilePreview.ts,ProfileScreen.tsx,index.ts}`; `src/features/funding/{types.ts,fixtures.ts,useFundingPreview.ts,FundingScreen.tsx,index.ts}`; `src/features/qr/{types.ts,fixtures.ts,useQrPreview.ts,QrScreen.tsx,index.ts}`.
- **Cần làm hồ sơ/KYC:** lấy/cập nhật hồ sơ; hiển thị cấp KYC từ server; xin quyền camera/thư viện và chọn ảnh; gửi đúng multipart; xử lý chờ duyệt/từ chối/đã duyệt/lỗi. `useProfilePreview(view).ui` đang chứa tên/cấp mẫu, không dùng làm quyền nghiệp vụ. Nút lưu và upload thật chưa nối; cần thêm callback vào model trước khi bật nút. Không sao chép kiểu DOM `File` của Web sang React Native.
- **Cần làm nạp/rút:** tạo đơn thật, lưu ID; mở trang thanh toán theo URL được backend trả; quay lại app và tra cứu đơn; rút dùng PIN chung rồi theo dõi giữ tiền/chi trả/thất bại/giải tỏa theo server. `useFundingPreview(view).onCheckStatus()` hiện chỉ mở thông báo mô phỏng, cần thay bằng truy vấn theo ID thật.
- **Cần làm QR:** xin quyền và quét thật; phân loại merchant và QR login; xử lý mã sai/hết hạn; hiển thị đúng người nhận/số tiền; merchant đi vào thanh toán qua contract Khoa cung cấp, QR login gọi interface Auth của Đạt. `useQrPreview(view).ui` và nút duyệt hiện chỉ đổi trạng thái mẫu. Không coi hình QR minh họa là mã dùng được.
- **Ranh giới:** Hữu là người sửa các file `features/qr/`, kể cả bố cục `login-confirm`; Đạt cung cấp phần Auth qua public export. Hữu không tự thay backend Payment của Khoa. Nếu thiếu contract funding/merchant, ghi yêu cầu cụ thể để chủ service xử lý.
- **Ca nhận việc:** lưu hồ sơ rồi mở lại còn dữ liệu; KYC từ chối quyền/ảnh không hợp lệ/gửi lỗi/chờ duyệt; tạo nạp rồi hủy/quay lại/tra cứu thành công và thất bại; không cộng tiền từ return URL. Rút bấm lặp/timeout/PIN sai/chi trả lỗi không mất tiền hai lần. QR sai/hết hạn/từ chối quyền/quét lặp không tạo hai khoản. Sandbox VNPAY thật còn phụ thuộc cấu hình IPN/return và đường quay về app; không ghi PASS khi mới xem mẫu.

### Gói việc 4 — Nguyên: thông báo và tiện ích

- **File chính:** `src/features/notifications/{types.ts,fixtures.ts,useNotificationsPreview.ts,NotificationsScreen.tsx,index.ts}`; `src/features/utilities/{types.ts,fixtures.ts,useUtilitiesPreview.ts,UtilitiesScreen.tsx,index.ts}`.
- **Cần làm thông báo:** danh sách/phân trang/chưa đọc; đọc một/đọc tất cả lưu ở backend; realtime theo phiên đăng nhập, dọn listener khi logout. `useNotificationsPreview(view)` đã có `items`, `totalCount`, `unreadCount`, `unreadOnly`, `setUnreadOnly`, `markRead(id)`, `markAllRead()` nhưng thay đổi hiện chỉ trong RAM. `useNotificationSummary(userId)` trong `index.ts` là hook API thật riêng, không coi danh sách mẫu đã dùng API này.
- **Cần làm tiện ích:** giá/mệnh giá theo contract; tra hóa đơn; tạo đơn có idempotency; dùng PIN của Đạt và luồng payment theo response; theo dõi đơn/thành công/thất bại/hoàn tiền. `useUtilitiesPreview(view, origin?)` trả `ui`; origin `telco`/`bill` giữ đúng bố cục kết quả nhưng chưa mang order ID thật.
- **Cần phối hợp:** dùng client/session chung; đề xuất thông tin route để mở thông báo tới đúng đơn cho Đạt. Không tự tạo token store/socket đăng nhập khác. Các giá 48.500/352.000 đồng là fixture để xem UI, không là giá giao dịch thật.
- **Ca nhận việc:** tài khoản A không thấy dữ liệu B; đọc rồi tải lại vẫn đã đọc; lọc chưa đọc cập nhật số lượng đúng; kết nối lại/logout không nhân đôi sự kiện. Tiện ích xử lý sai mã/không nợ/đã trả/đối tác lỗi/PIN sai/bấm lặp/timeout; trạng thái hoàn tiền phải lấy từ server.

### API tham chiếu đã đối chiếu mã nguồn

Các path dưới đây tính sau base URL `/api`, dùng chung Gateway với Web. Bảng xác nhận **đã tìm thấy trong source**, không xác nhận đã chạy thành công trên mobile. Trước khi code, owner vẫn đọc schema request/response, middleware, mã lỗi và quyền truy cập của endpoint.

| Người dùng API | Endpoint hiện có | Nguồn đối chiếu tính từ `Frontend/` hoặc `Backend/` |
|---|---|---|
| Đạt — Auth/PIN | `POST /auth/signup`, `/auth/signin`, `/auth/refresh`, `/auth/signout`; `GET /auth/pin/status`; `POST /auth/pin/setup`, `/auth/pin/change`, `/auth/pin/verify` | `packages/api-client/src/index.ts`; `src/features/auth/api/auth.api.ts`; Backend `services/auth-service/src/routes/pinRoute.ts` |
| Đạt + Hữu — QR login | `POST /auth/qr-login/init`; `GET /auth/qr-login/:id/status`; `POST /auth/qr-login/confirm` | Web `src/features/auth/api/auth.api.ts`; Backend `services/auth-service/src/routes/qrLoginRoute.ts`. Init/poll thuộc phía Web; mobile không tự tạo phiên thay Web |
| Khoa — ví/P2P | `GET /wallets/me`, `/wallets/me/ledger`; `GET /users/lookup`; `POST /payments/p2p/quote`, `/payments/p2p/checkout`; `POST /payments/:id/confirm`; `GET /payments/:id` | `packages/api-client/src/index.ts`; Backend `services/payment-service/src/routes/payment.routes.ts` |
| Hữu — hồ sơ/KYC | `GET /users/me`; `GET/PUT /users/by-auth/:authUserId`; `POST /users/kyc/documents`; `GET /users/me/kyc` | Web `src/features/user/api/user.api.ts`; Backend `services/user-service/src/routes/userRoute.ts` |
| Hữu — funding | `POST /payments/topups`; `GET /payments/topups/:id`; `POST /funding/cash-out`; `GET /funding/cash-out/:id`; `POST /funding/cash-out/:id/confirm` | Web `src/features/funding/api/funding.api.ts`; Backend `services/payment-service/src/routes/topup.routes.ts` cho nạp. Đối chiếu tiếp schema và route cash-out trước khi viết adapter |
| Hữu + Khoa — QR merchant | `GET /merchants/:merchantId/outlets/:outletId/qr`; `POST /payments/checkout` | Web `src/features/merchant/api/merchant.api.ts`; Backend `services/payment-service/src/routes/payment.routes.ts`. API lấy QR cho merchant không đồng nghĩa API giải mã QR cho khách; contract payload/lookup khi quét cần hai bên chốt |
| Nguyên — thông báo | `GET /notifications/me`; `PATCH /notifications/:id/read`, `/notifications/me/read-all`; `GET /notifications/socket-ticket` | `packages/api-client/src/index.ts`; socket ticket không tự thay cấu hình realtime/native push |
| Nguyên — tiện ích | `POST /utilities/topup`; `GET /utilities/bills/lookup`; `POST /utilities/bills/pay`; `GET /utilities/orders/:id` | Web `src/features/utilities/api.ts`; Backend `services/utilities-service/src/routes/utilityRoute.ts` |

Adapter mobile dùng instance `api` từ `src/lib/api.ts`; có nhóm API dùng chung hoặc `api.http` cho chức năng chưa có wrapper. API Web là nguồn tham khảo contract, không import nguyên adapter Web nếu phụ thuộc DOM, cookie hoặc client Web.

**Những điểm phải chốt trước khi nối, không được coi là đã giải quyết:**

1. PIN status: shared client đang khai báo `configured/lockedUntil`, service trả `hasPin/isLocked/remainingLockSeconds`. Đạt đối chiếu response qua Gateway và sửa mapping/contract có kiểm tra tương thích Web; không ép kiểu để bỏ qua.
2. Logout mobile: shared `signOut` đang gửi body `{}`; phải xác minh refresh token có thực sự được gửi và thu hồi ở server. Xóa token local không tự chứng minh phiên server đã bị thu hồi.
3. P2P checkout nhận `destinationUserId`, `amount`, `note?` và `Idempotency-Key`; confirm gửi token bằng **header `X-Transaction-Token`**, không phải body. PIN verify nhận `pin`, `paymentId`, `amount`. Các loại giao dịch khác phải đối chiếu response tạo đơn để lấy đúng payment ID/số tiền, không dùng order ID theo phỏng đoán.
4. Camera/ảnh KYC, mở VNPAY/quay lại app, giải mã QR, thiết bị và native push chưa có đủ adapter/contract được nghiệm thu. Owner nêu phần thiếu trước khi bật nút thật; không cần viết lại khung Stitch vì thiếu API.

### File chung và phần giao nhau: ai được thực hiện thay đổi

| File/phần | Người thực hiện thay đổi chung | Cách phối hợp |
|---|---|---|
| `App.tsx`, `app.config.ts`, `src/app/`, `src/components/`, `src/lib/`, `src/theme/`, font/assets chung, README | Đạt | Owner feature nêu props/route/trạng thái thiếu và lý do; Đạt ghép hoặc review PR thay đổi chung trước khi merge |
| `apps/mobile/package.json`, `Frontend/package.json`, `Frontend/package-lock.json`, `Frontend/packages/api-client/` | Đạt | Gửi tên package/phiên bản/lý do hoặc diff API; không tự cài đồng thời trên các nhánh rồi chọn một lockfile khi conflict |
| Auth/PIN dùng bởi các luồng tiền | Đạt; owner feature làm bên gọi | Chốt callback, ID và vòng đời token; không sao chép PIN vào từng feature |
| Toàn bộ `features/qr/`, bao gồm màn xác nhận login Web | Hữu | Đạt cung cấp public Auth interface; Khoa cung cấp contract payment. Hai người không sửa đồng thời `QrScreen.tsx`/`useQrPreview.ts` |
| Số dư/lịch sử sau nạp, rút, tiện ích, thanh toán QR | Khoa giữ model wallet; Hữu/Nguyên giữ luồng đơn của mình | Thống nhất tín hiệu refresh/invalidation; không sửa fixture ví để giả lập kết quả API |

Quyền sở hữu là cách chia việc để giảm conflict, không cấm sửa lỗi cần thiết. Khi phải đổi interface chung, ghi rõ file, bên gọi bị ảnh hưởng, reviewer và ca kiểm tra trong PR; thực hiện phối hợp một lần, không để mỗi người tự đổi một kiểu.

### Thứ tự làm và điều kiện bàn giao PR

1. **Đạt chốt bản nền:** review diff, chạy các kiểm tra bên dưới, commit và chia sẻ revision. Nhóm chạy được UI trước khi nhận việc. UI đã được Đạt xem không thay thế kiểm thử Android.
2. **Đạt chốt interface nền:** authenticated navigation, phiên, PIN và nơi giữ trạng thái luồng. Các thành viên có thể đồng thời chuẩn bị adapter/schema trong feature của mình; chưa nối nút giao dịch thật qua callback mẫu.
3. **Nhận việc theo feature:** Khoa làm ví/P2P; Hữu làm hồ sơ/KYC/funding/QR; Nguyên làm thông báo/tiện ích. Tên nhánh gợi ý: `feat/mobile-auth`, `feat/mobile-wallet-payment`, `feat/mobile-profile-funding-qr`, `feat/mobile-notification-utilities`; README không tự tạo các nhánh này.
4. **Ghép từng luồng:** ví → P2P → PIN → trạng thái; hồ sơ/KYC; nạp/rút; QR; thông báo/tiện ích theo phụ thuộc thực tế. Đạt ghép thay đổi điều hướng tuần tự. Không gộp nhiều luồng chưa kiểm tra vào một PR lớn.
5. **Nghiệm thu:** owner chạy thành công/lỗi/mất mạng/bấm lặp, ghi thiết bị và bằng chứng; người khác review. Luồng chưa có backend/cấu hình thật được ghi đang chờ, không đổi thành PASS vì UI có thể chuyển màn.

Mỗi PR hoặc tin nhắn bàn giao phải đủ các mục sau; dùng ngay phần mô tả PR, không bắt buộc tạo thêm file tài liệu:

```text
Owner / feature:
Commit nền / nhánh:
Luồng trước và sau thay đổi:
File đã sửa; file chung cần Đạt review:
Endpoint + request/response/mã lỗi đã đối chiếu:
Model/callback thay đổi; bên gọi cần cập nhật:
Phần còn fixture / phụ thuộc chưa xong:
Thiết bị, lệnh kiểm tra, ca thành công/lỗi/bấm lặp và kết quả thực tế:
Ảnh hoặc video; người review:
```

### Hợp đồng frontend dùng chung

- Đi qua `index.ts` của feature. Đạt giữ `MobileTabParams`, `MobileStackParams`, `FeatureRoute`; cần route hoặc tham số mới thì đề xuất diff riêng. Params chỉ chứa view/id/ngữ cảnh không nhạy cảm; không PIN, mật khẩu, token, ảnh CCCD hoặc callback.
- Screen nhận dữ liệu và callback; hook quản lý trạng thái/draft; adapter gọi API chung. Giữ tiền ở dạng chuỗi, thời gian ISO/UTC và mã lỗi backend. Tiền giữ, capture và release phải theo trạng thái backend, không suy ra từ màu hoặc timer UI.
- `ScaffoldNavigation` có `onBack`, `onExit`, `actions`, `onItemPress`, `onNext`, `nextLabel`. **`onNext` hiện chỉ điều hướng fixture, không phải xác nhận giao dịch. Không gắn API tiền vào nút mẫu.**
- Hợp đồng bàn giao là tên hook và kiểu model/callback hiện có. Thành viên viết API/queries/schemas rồi thay nguồn dữ liệu trong hook qua adapter phù hợp, giữ giao diện và kiểu trả về ổn định. Nguồn fixture chỉ dùng ở nhánh preview; nhánh thật phải được mount sau xác thực và không lấy fixture che lỗi API. Không gọi HTTP trong component. Nhánh đã đăng nhập hiện vẫn là màn chào cũ, chưa tự đưa các màn mẫu thành ví thật.
- Trước khi viết adapter, owner chốt request/response/mã lỗi với route/OpenAPI hiện tại. Đăng ký/PIN/QR và các endpoint cũ trong Word cần đối chiếu; không sửa backend chỉ để khớp tên cũ.

### Quy trình nhận việc để giảm xung đột

1. Đạt chuẩn bị một commit nền đã kiểm tra để chia sẻ. Các thay đổi đang ở working tree chưa được coi là bản nền đã bàn giao; không gửi nguyên `node_modules`, `.env.local`, cache hoặc secret.
2. Mỗi thành viên tiếp tục dùng nhánh của mình, kiểm tra đã có khung Stitch, mở preview của phần mình và xác nhận môi trường chạy trước khi sửa.
3. Mỗi gói việc ghi: owner, file được sửa, màn/luồng, contract API, phần đang mock, phụ thuộc, ca kiểm và bằng chứng. Owner review kiểu/callback trước; phần chưa chốt ghi rõ, không đoán.
4. Thành viên sửa feature được giao. `AppRoot`, `MobileNavigator`, `navigation.ts`, component/token/client chung, `package.json`, lockfile và `packages/api-client` cần phối hợp Đạt trước. Người cần dependency mới gửi tên/lý do; tránh nhiều người tự cài package cùng lúc.
5. PR nhỏ, nêu hành vi thay đổi và cách thử, có ít nhất một người khác review. Cập nhật từ nhánh tích hợp và xử lý conflict theo ý nghĩa hai thay đổi; không chọn toàn bộ Current/Incoming theo tên người.
6. Merge tuần tự theo phụ thuộc, chạy lại luồng liên quan. Main/nhánh tích hợp phải chạy được; chỉ ghi hoàn thành khi ca kiểm thực sự đạt. Chưa nghiệm thu thiết bị không ghi là Android PASS.

### Các mốc trước khi giao việc nối API

- Nền: mọi thành viên chạy được bốn tab, stack và hai chế độ; xác nhận Android bên cạnh iPhone đang dùng để xem UI.
- Giao diện: đã dựng các màn/biến thể hiện có; owner cần xem trên thiết bị, thống nhất trường/trạng thái và điều chỉnh font/icon/khoảng cách trước khi nghiệm thu hình ảnh. Không coi giao diện mẫu là nghiệp vụ đã hoàn thành.
- Contract: request/response/mã lỗi, callback, người sở hữu phần giao nhau và dữ liệu kiểm thử được chốt.
- Tích hợp: dùng cùng Gateway; test thành công/lỗi/mất mạng, bấm lặp và trạng thái chưa rõ; có chứng cứ và một reviewer.

Mỗi phần cần chốt endpoint, kiểu response, mã lỗi và trạng thái nghiệp vụ trước khi nối. Để dữ liệu mẫu riêng và đánh dấu rõ; khi thay bằng API thật giữ giao diện và kiểu trả về của hook ổn định. Lỗi API phải hiện trạng thái lỗi, không thay bằng dữ liệu mẫu giả thành công.

Kiểm tra tại `Frontend`:

```powershell
npm run typecheck --workspace @finvault/mobile
npm run test --workspace @finvault/api-client
npm run check
```

`npm run check` bao gồm bộ kiểm tra Web, không thay thế typecheck và kiểm tra thiết bị mobile. Để kiểm tra bundle native mà chưa build APK/IPA, chạy `npx expo export --platform ios --platform android --no-bytecode --output-dir <thu-muc-tam>` từ `apps/mobile`.

Trên thiết bị, kiểm bản nền theo thứ tự:

1. Mở bản phát triển: vào tab Ví với nhãn mẫu, không cần Gateway. Đổi cả bốn tab; Android Back trở lại tab trước theo lịch sử.
2. Từ Ví mở Chuyển/Nạp/Rút/Tiện ích và chuông Thông báo. Từ Lịch sử bấm dòng giao dịch; Back trở về đúng màn trước.
3. Đi các nút tiếp tục trong P2P/rút/tiện ích ở chế độ mô phỏng; nhấn giữ nhãn **Mô phỏng** để chọn kịch bản. Kiểm PIN mẫu đúng loại luồng. Thao tác này không gửi dữ liệu nhập và không xác nhận giao dịch.
4. Tab Tôi mở KYC/Đổi PIN; danh mục 25 khung nằm trong công cụ khi nhấn giữ nhãn Mô phỏng. Tab Quét mở quyền/QR thanh toán/QR login mẫu; chưa xin quyền camera thật.
5. Kiểm tai thỏ/thanh hệ thống, bàn phím, cỡ chữ lớn và không bị cộng safe area hai lần giữa header/tab và nội dung.
6. Chọn Thử đăng nhập thật. Bản mẫu bị unmount; kiểm đăng nhập → đăng ký → quay lại; form lỗi, hiện/ẩn mật khẩu. Auth thật cần Gateway truy cập được và tài khoản thử riêng.
7. Với backend thật: khôi phục sau khi mở lại chế độ auth, đăng xuất hoàn tất rồi mở lại không khôi phục phiên cũ. Chế độ production phải luôn qua auth dù cấu hình start mode là preview.

Trước nghiệm thu phải chạy lại trên Android. Kiểm bundle hoặc quan sát iPhone không thay thế bước này.

## Bàn giao khung giao diện — 29/11/2026

Toàn bộ 27 màn/biến thể trong app đã có bố cục riêng: 2 màn đăng nhập/đăng ký, 3 màn ví, 4 màn PIN/thiết bị, 4 màn chuyển tiền, 4 màn nạp/rút, 2 màn hồ sơ/KYC, 1 màn thông báo, 3 màn tiện ích và 4 màn QR. Thiết bị là giao diện chờ contract, không phải quản lý phiên đã hoạt động. Đây là phạm vi khung UI, không phải nghiệm thu tích hợp API hoặc cam kết khớp từng pixel; font hiện dùng Be Vietnam Pro từ asset TTF cục bộ; icon dùng Lucide SVG. Chưa nghiệm thu khớp từng pixel trên thiết bị thật.

Để xem hết: **Tôi → nhấn giữ “Mô phỏng” → Danh mục 25 khung**; hai màn đăng nhập/đăng ký nằm ở luồng Auth riêng. Không cần Docker/Gateway để xem fixture. Nếu Metro đang chạy, reload Expo Go; nếu chưa chạy, mở terminal tại `apps/mobile` và dùng `npx expo start --go --tunnel --clear` theo cấu hình Expo account hiện có.

Tự kiểm các nhóm:

1. Chuyển tiền: tra cứu người nhận mẫu, nhập/chọn nhanh tiền; chọn kịch bản sai tiền, thiếu số dư, vượt hạn mức; mở báo giá → xác thực → PIN → kết quả. Bước sau dùng khoản mẫu 60.000 ₫, không theo số tùy ý vừa nhập.
2. Nạp/rút: chọn tiền, xem các kết quả nạp; rút qua PIN rồi thử các giai đoạn tạo lệnh/giữ tiền/chờ chi trả/thành công/giải tỏa. Nạp mẫu 100.000 ₫; rút mẫu 500.000 ₫.
3. Tiện ích: chọn nhà mạng/mệnh giá, xem giá mẫu; hóa đơn chọn **Tra cứu hóa đơn** trong chế độ mô phỏng, thử không nợ/sai mã/lỗi đối tác/đã trả. Đi qua PIN: điện thoại giữ 48.500 ₫, hóa đơn giữ 352.000 ₫.
4. Hồ sơ/KYC: nhập form; đổi kịch bản chưa nộp/đủ ảnh/đang gửi/chờ duyệt/từ chối/đã duyệt/lỗi tệp/lỗi quyền. Camera/thư viện/gửi thật vẫn khóa.
5. Thông báo: lọc chưa đọc, bấm một thông báo, **Đã đọc tất cả**; thay đổi chỉ trong RAM, không phát read receipt.
6. QR: xem khung camera, quyền, mã sai/hết hạn/đã dùng/lỗi mạng. Thanh toán QR → PIN → biên nhận giữ khoản mẫu 65.000 ₫. QR login chỉ có xác nhận mẫu, không khẳng định trình duyệt đã đăng nhập.
7. PIN: thử bàn phím, xóa một số mẫu, đi các bước tạo/đổi; mở bảng PIN xác thực, thử sai/khóa/hết hạn/lỗi mạng và đóng bảng bằng nút Đóng hoặc Android Back. Không dùng PIN thật.
8. Với mỗi feature, nhấn giữ nhãn **Mô phỏng** ở header để kiểm loading/rỗng/lỗi và thử lại. Tiếp tục kiểm safe area, bàn phím và chữ lớn trên máy thật.

Kiểm tra đã thực hiện:

- TypeScript mobile và lint: PASS.
- `npm run check`: PASS, 68/68 Node test, build Web; còn 16 warning lint có sẵn.
- Metro export JavaScript iOS/Android: PASS; artifact ở thư mục tạm hệ thống, không tạo APK/IPA hoặc file test trong repo.
- Chiếu component React Native sang DOM để kiểm trình bày: 27 màn × 2 kích thước (390/1280), không lỗi JavaScript hoặc tràn ngang; 7 ca tương tác mẫu PASS. Shim không mô phỏng toàn bộ native layout/quyền/camera, nên kết quả không thay kiểm thiết bị thật.
- Chưa kiểm trực tiếp trên iPhone/Android cho lượt thay đổi này; chưa thử API thanh toán/PIN/KYC/camera/push, chưa commit/push.

## Kết quả kiểm tra bản nền — 27/11/2026

- Mobile TypeScript và lint: PASS. `expo install --check`: dependency khớp Expo SDK 58.1.0.
- 12 ca kiểm nền/điều hướng chạy trực tiếp: PASS, gồm production không vào preview, mặc định phát triển, bốn tab, Back bằng reducer React Navigation thật, ngữ cảnh PIN và route không mang credential. Script dùng dữ liệu giả, không gọi API tiền.
- `npm run check`: PASS, gồm 68 Node test và build Web; còn 16 warning lint cùng cảnh báo build hiện có.
- `npm run test:unit -- --maxWorkers=2 --minWorkers=1`: 262/262 PASS trong 30 file sau đồng bộ React/ReactDOM 19.3.0. Kiểm render ReactDOM tối thiểu cũng PASS; lỗi lệch phiên bản đã tái hiện trước khi sửa.
- Export JavaScript bản phát triển iOS/Android: PASS. Đây không phải build APK/IPA và không thay kiểm thử trên máy thật.
- Chưa có kiểm chứng thiết bị cho bản điều hướng mới, chưa nghiệm thu toàn bộ API mobile, chưa commit/push hay thông báo thành viên thay người dùng.

Audit cần theo dõi riêng: `npm audit --json` cuối lượt báo 28 mục (2 low, 11 moderate, 13 high, 2 critical); hai mục critical là `vitest` và `tinypool` trong công cụ kiểm thử. Đây là cảnh báo dependency, không phải 28 ca kiểm chức năng thất bại. Chưa tự chạy `npm audit fix --force` hoặc nâng toàn bộ tooling ngoài phạm vi nền này; cần review phương án cập nhật trước khi coi bản nền đủ điều kiện phát hành.

Sửa lỗi iPhone `Cannot convert BigInt to number`: formatter cũ đưa BigInt vào `Intl.NumberFormat` ngay khi import fixture. Formatter hiện nhóm chữ số trên chuỗi, không phụ thuộc khả năng nhận BigInt của Intl và không ép tiền sang Number. Đã kiểm 12 giá trị hợp lệ, 8 giá trị bị từ chối và import bốn nhóm fixture trong môi trường mô phỏng Intl từ chối BigInt. Vẫn cần tải lại và xác nhận trên iPhone thực tế.


## Sửa sai lệch với Stitch — 29/11/2026

- Bỏ header navigator bị lặp, dùng header riêng theo bố cục màn; tab bar có icon vector và nút QR nổi. Header/tab native vẫn cần xem trực tiếp trên iPhone/Android.
- `Screen` hỗ trợ header/footer ngoài vùng cuộn, giữ nút chính ở đáy; công cụ kiểm thử chuyển vào `PreviewInspector` riêng.
- `ScreenHeader`, `AmountField`, các feature screen được chỉnh theo ảnh/HTML v2. Không thay bằng ảnh nền chứa toàn bộ giao diện hoặc WebView.
- Thêm `expo-font`, `react-native-svg`, `lucide-react-native`; `expo install --check` PASS theo SDK đang dùng. Asset Be Vietnam Pro Regular/Medium/SemiBold/Bold và giấy phép OFL ở `assets/fonts/`. Không tải font qua mạng khi mở app.
- Không sửa backend hoặc contract API. Đăng nhập/đăng ký giữ các trường và validation hiện có; thiết bị vẫn chờ nguồn phiên, không dựng danh sách thiết bị giả như chức năng đã hoạt động.
- Kết quả: mobile TypeScript PASS, `npm run check` PASS (68 test, 16 warning có sẵn), export native iOS/Android PASS với đủ bốn asset font. Bản render qua DOM đã kiểm 27 màn × 2 kích thước, không lỗi JS/tràn ngang; 5 ca tương tác PASS. Đây không phải bằng chứng pixel-perfect trên máy thật.
- Bộ ảnh Stitch / trước / sau ở `D:/PTPMHDV/FinVault_Mobile_Stitch_Sua_Lai_20261129/index.html`; ảnh gốc và ảnh trước được giữ nguyên để đối chiếu.

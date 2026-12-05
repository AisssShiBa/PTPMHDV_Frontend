# FinVault · Bàn giao tích hợp tuần 5

Ngày 05/12/2026 · Frontend `4ff3150` · Backend `76ab0a1`.

Đạt đã ghép luồng sau đăng nhập cho Ví, Lịch sử, Chuyển tiền, Quét, Thiết bị, Hồ sơ/KYC, Thông báo, Nạp/Rút và Tiện ích. Trong luồng rút, màn PIN chung nhận mã lệnh rút và số tiền từ server. Nạp và rút lấy kết quả qua Gateway. Ví và lịch sử được làm mới khi backend báo kết quả phù hợp.

## D08

| Ca | Kết quả quan sát | Bước còn lại |
|---|---|---|
| T25 | Gateway thử nghiệm từ chối số điện thoại sai, mệnh giá sai và hóa đơn không có. Hai loại đơn hợp lệ xác nhận bằng `paymentId` và số tiền lấy từ Payment. | Bấm thử hai form và PIN trên Android. |
| T26 | Gateway thử nghiệm trả cùng mã đơn khi gửi lặp. Lỗi nhà cung cấp hoàn về số dư ban đầu. Timeout giữ trạng thái chờ và chưa hoàn sớm. | Đối chiếu màn kết quả trên Android. |
| DoD | Đã cố định hai commit tích hợp local. Mobile typecheck, `npm run check`, 55 test Mobile và bundle Android đạt. Metro trả bundle iOS thành công. | Các owner review luồng và xác nhận merge. |

## D09

**Trạng thái tuần 5: chưa đóng.** Các kết quả dưới đây ghi theo phạm vi đã chạy. Kết quả API, bài kiểm tra tự động và bằng chứng từ bản trước cần được đối chiếu khi ký nghiệm thu bản release.

| Ca | Kết quả hoặc bằng chứng hiện có | Còn phải xác nhận |
|---|---|---|
| T01 | Kết quả cài sạch và Expo dependency có trong sheet D07. | 4 người chạy cùng SHA và môi trường. |
| T02 | 20/20 test client chung, 116/116 test Frontend trong `npm run check` và 262/262 test Web Vitest đạt. | Reviewer chốt contract dùng cho bản release. |
| T03–T04 | T03 có bằng chứng khôi phục trên Mobile và test refresh đồng thời. T04 chạy lại qua Gateway, refresh token đã xoay bị từ chối HTTP 401 `TOKEN_REUSE_DETECTED` sau đăng xuất. | Chạy lại thao tác Mobile trên đúng cặp commit. |
| T05 | Android trước đó đã kiểm tab, khôi phục và guard sau đăng xuất. | Kiểm lại sau khi các màn mới được nối. |
| T06–T07 | Sheet có bằng chứng Gateway cho PIN 6 số, khóa PIN và token xác nhận một lần. | Ghép với xác nhận của owner trên bản tích hợp. |
| T08 | Gateway đã kiểm mã đúng duyệt đúng phiên Web, hủy, nonce sai và replay. | Quét bằng camera và kiểm QR hết hạn trên thiết bị. |
| T09 | Xuất bundle Android và tải bundle iOS thành công. | Kiểm quyền camera/ảnh, Back, bàn phím và quay lại từ trình duyệt trên Android. |
| T10–T12 | Bộ test Ví/Ledger/P2P trong `npm run check` đạt. [Bàn giao K09](../handover/k09-wallet-payment-pr-handover.md) có chi tiết từng nhóm. | Wallet và Ledger với hai tài khoản trên thiết bị. |
| T13 | Gateway trên dữ liệu tổng hợp xác nhận chỉ một Payment cho lần gửi lặp, biên lai `SUCCESS`, ví gửi 40.000 ₫ và ví nhận 60.000 ₫. Mỗi ví có một bút toán chuyển tiền tương ứng. | Bấm và đối chiếu biên lai trên Android. |
| T14–T16 | [Hồi quy Backend K07](../../../Backend/docs/evidence/k07-money-core-regression.md) ghi kết quả timeout, refund, tranh chấp A1 và hạn mức A9. | Owner đối chiếu bằng chứng và chốt T14–T16 trên bản release. |
| T17 | Gateway chạy lại thành công lưu hồ sơ, đọc lại, giữ trường không đổi và không nâng tier bằng dữ liệu từ form. | Thao tác lưu trên Mobile. |
| T18 | N08 qua Web Admin → iPhone đạt. Ví tự lên cấp 1 và hạn mức ngày tăng từ 500.000 ₫ lên 20.000.000 ₫. Lần gọi lại Ví đầu tiên sau duyệt khoảng 1,3 giây. Kịch bản Gateway còn kiểm từ chối/nộp lại, sự kiện và số dư. | Chụp hoặc chọn ảnh, hủy và từ chối quyền trên Android. |
| T19–T20 | Có test parser và xác minh QR Merchant phía server theo [bàn giao Hữu](../handover/mobile-huu-acceptance.md). | Camera, quyền và thanh toán Merchant hoàn chỉnh trên thiết bị. |
| T21 | Gateway thử nghiệm dùng return đã ký nhưng chưa có IPN. Đơn vẫn `PENDING`, số dư và ledger không đổi. | Mở trình duyệt từ Mobile và quay lại app. |
| T22 | **BLOCKED.** Chưa xác nhận terminal và URL HTTPS nhận IPN của VNPAY Sandbox thật. | Hữu xác nhận cấu hình, chạy giao dịch sandbox và đối chiếu một IPN, một credit. |
| T23 | Stack riêng chạy mock payout thành công, từ chối và timeout rồi đối soát. Thành công capture một lần, từ chối release, timeout giữ hold đến khi có kết quả. | Thử màn PIN và màn kết quả trên Mobile. |
| T24 | Gateway kiểm danh sách đúng owner, đánh dấu một thông báo và tất cả đã đọc vẫn đúng sau tải lại. N08 đã quan sát được ứng dụng iPhone cập nhật Ví qua sự kiện. | Đo mục tiêu T24 trên bản release và kiểm đổi tài khoản. |
| T25–T26 | Bằng chứng Gateway ở bảng D08. | Kiểm UI Android. |
| T27 | Bằng chứng A8 và các test đồng bộ Ví được dẫn trong [bàn giao K09](../handover/k09-wallet-payment-pr-handover.md). | Reviewer đối chiếu bằng chứng sửa cache, hold và audit trên bản release. |
| T28 | [Bằng chứng N09](N09/README.md) ghi phục hồi sự kiện RabbitMQ, chống trùng trên stack riêng. | Owner xác nhận phạm vi và revision nghiệm thu. |
| T29 | iPhone đã đăng ký thiết bị và nhận vé Socket.IO. Test giữ nguyên thiết bị hiện tại đạt. | Thử thu hồi thiết bị khác trên Android và kiểm ranh giới giữa thiết bị với phiên Auth. |
| T30 | Chưa ký xác nhận đủ bốn owner. | Chốt kết quả Must, blocker, SHA và chữ ký trong sheet. |

## D10

Diễn tập theo [runbook demo hiện có](../handover/huu-fe-demo-runbook.md) sau D09. Ghi hai lượt 15 phút, người theo dõi, thời lượng thực tế và sự cố. Ghi rõ phần mô phỏng và phần VNPAY Sandbox có bằng chứng. Chưa diễn tập cùng người theo dõi.

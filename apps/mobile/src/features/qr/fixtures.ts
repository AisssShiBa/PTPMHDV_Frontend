import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewVariant } from '../../lib/previewTypes'
import type { QrView, WebLoginQr } from './types'

export const qrFixture: WebLoginQr = { qrId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', nonce: 'fixture-nonce-not-a-real-qr', expiresAt: '2026-11-27T03:44:00Z' }

export const qrPages: Record<QrView, ScaffoldPage> = {
  "scan": {
    "title": "Quét mã QR",
    "description": "Khung camera, phân loại QR và chống nhận lặp.",
    "rows": [
      {
        "label": "Camera",
        "value": "Chưa khởi tạo trong bản khung"
      },
      {
        "label": "Loại hỗ trợ dự kiến",
        "value": "Đăng nhập Web / thanh toán merchant"
      }
    ],
    "notice": "Chưa xin quyền hoặc mở camera. Cần kiểm tra QR với backend trước khi xác nhận.",
    "action": "Mở camera"
  },
  "permission": {
    "title": "Quyền truy cập camera",
    "description": "Khung chưa cấp quyền, từ chối và mở Cài đặt.",
    "notice": "Chỉ xin quyền khi người dùng mở quét QR. Không yêu cầu quyền camera khi đăng nhập.",
    "action": "Cho phép camera"
  },
  "login-confirm": {
    "title": "Đăng nhập FinVault Web?",
    "description": "Khung xác nhận sau khi quét QR đăng nhập.",
    "rows": [
      {
        "label": "Tài khoản minh họa",
        "value": "an@example.com"
      },
      {
        "label": "Yêu cầu mẫu",
        "value": "DEMO-WEB-LOGIN"
      }
    ],
    "notice": "Chỉ xác nhận nếu chính bạn đang mở Web. Thời hạn lấy từ yêu cầu thật; không tự suy ra Web đã nhận phiên.",
    "action": "Xác nhận đăng nhập Web"
  },
  "merchant-confirm": {
    "title": "Thanh toán QR",
    "description": "Khung merchant/outlet và tiền sau khi QR đã được xác minh.",
    "rows": [
      {
        "label": "Điểm thanh toán mẫu",
        "value": "Highlands · Bàn 12"
      },
      {
        "label": "Số tiền",
        "value": "Nhập từ bàn phím sau khi xác minh QR"
      }
    ],
    "notice": "Không tin tên cửa hàng/số tiền chỉ từ chuỗi quét. Contract QR merchant cần đối chiếu trước khi nối.",
    "action": "Xác nhận và nhập PIN"
  }
}

export const qrViews = [
  {
    "id": "scan",
    "label": "Quét QR"
  },
  {
    "id": "permission",
    "label": "Quyền camera"
  },
  {
    "id": "login-confirm",
    "label": "Xác nhận đăng nhập Web"
  },
  {
    "id": "merchant-confirm",
    "label": "Xác nhận thanh toán QR"
  }
] as const satisfies readonly { id: QrView; label: string }[]

export const qrUi = {
  merchant: { code: 'HLND-HCM-B12', note: 'HLND Bàn 12 · Thanh toán QR', amount: 'Chưa nhập số tiền', fee: '0 ₫ (Miễn phí)', available: '1.250.000 ₫', balanceAfter: 'Tính sau khi nhập số tiền' },
  states: [
    { value: 'ready', label: 'Sẵn sàng', title: 'Đưa mã QR vào khung', message: 'Khung camera minh họa. Chưa mở camera thiết bị.', tone: 'neutral' },
    { value: 'processing', label: 'Đang đọc', title: 'Đang xử lý mã QR', message: 'Mô phỏng giao diện chống nhận mã lặp.', tone: 'warning' },
    { value: 'invalid', label: 'Không hợp lệ', title: 'Mã QR không hợp lệ', message: 'Chỉ nhận QR thuộc hệ thống FinVault sau khi được kiểm tra.', tone: 'error' },
    { value: 'expired', label: 'Hết hạn', title: 'Mã QR đã hết hạn', message: 'Yêu cầu mã mới rồi quét lại.', tone: 'warning' },
    { value: 'used', label: 'Đã dùng', title: 'Mã QR đã được sử dụng', message: 'Không tiếp tục xác nhận với mã này.', tone: 'error' },
    { value: 'offline', label: 'Mất kết nối', title: 'Không thể kiểm tra mã QR', message: 'Kiểm tra kết nối trước khi tiếp tục.', tone: 'error' },
  ] satisfies PreviewVariant[],
  permissions: [
    { value: 'ask', label: 'Chưa cấp quyền', title: 'Cho phép truy cập camera', message: 'FinVault dùng camera để quét QR thanh toán và đăng nhập Web.', tone: 'neutral' },
    { value: 'denied', label: 'Đã từ chối', title: 'Camera chưa được cấp quyền', message: 'Khi ghép camera thật, người dùng có thể cấp lại quyền trong Cài đặt.', tone: 'warning' },
  ] satisfies PreviewVariant[],
  confirmations: [
    { value: 'ready', label: 'Sẵn sàng', title: 'Kiểm tra thông tin trước khi xác nhận', message: 'Chỉ xác nhận đăng nhập do chính bạn yêu cầu hoặc đúng điểm thanh toán.', tone: 'neutral' },
    { value: 'sending', label: 'Đang gửi', title: 'Đang gửi xác nhận', message: 'Mô phỏng trạng thái chờ, không gửi xác nhận thật.', tone: 'warning' },
    { value: 'expired', label: 'Hết hạn', title: 'Yêu cầu đã hết hạn', message: 'Quét mã mới trước khi tiếp tục.', tone: 'error' },
    { value: 'qr-expired', label: 'QR hết hạn', title: 'Mã QR đã hết hạn', message: 'Yêu cầu QR mới tại điểm thanh toán hoặc trên trang đăng nhập.', tone: 'warning' },
    { value: 'offline', label: 'Lỗi mạng', title: 'Chưa xác định được kết quả xác nhận', message: 'Kiểm tra trạng thái trước khi xác nhận lại.', tone: 'error' },
    { value: 'approved', label: 'Đã tiếp nhận', title: 'Đã tiếp nhận xác nhận (mẫu)', message: 'Không đồng nghĩa với trình duyệt đã nhận phiên hoặc tiền đã được trừ.', tone: 'success' },
  ] satisfies PreviewVariant[],
}

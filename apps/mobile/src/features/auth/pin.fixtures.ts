import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewVariant } from '../../lib/previewTypes'
import type { PinOrigin, PinStatus, PinView } from './pin.types'

export const pinFixture: PinStatus = { hasPin: true, isLocked: false, remainingLockSeconds: 0 }

export const pinOriginRows: Record<PinOrigin, readonly { label: string; value: string }[]> = {
  qr: [{ label: 'Loại giao dịch', value: 'Thanh toán QR' }, { label: 'Người nhận', value: 'Highlands · Bàn 12' }, { label: 'Số tiền thanh toán', value: '65.000 ₫' }],
  payment: [{ label: 'Loại giao dịch', value: 'Chuyển tiền cá nhân' }, { label: 'Người nhận', value: 'TRẦN V** BÌNH' }, { label: 'Số tiền thanh toán', value: '60.000 ₫' }],
  cashout: [{ label: 'Loại giao dịch', value: 'Rút tiền mô phỏng' }, { label: 'Nơi nhận', value: 'SimBank •••• 5678' }, { label: 'Số tiền rút', value: '500.000 ₫' }],
  telco: [{ label: 'Loại giao dịch', value: 'Nạp điện thoại' }, { label: 'Mệnh giá', value: '50.000 ₫' }, { label: 'Số tiền thanh toán', value: '48.500 ₫' }],
  bill: [{ label: 'Loại giao dịch', value: 'Hóa đơn EVN (mô phỏng)' }, { label: 'Số tiền thanh toán', value: '352.000 ₫' }],
}

export const pinPages: Record<PinView, ScaffoldPage> = {
  setup: {
    title: 'Tạo mã PIN',
    description: 'Khung nhập PIN mới và xác nhận lại.',
    fields: [
      { id: 'pin', label: 'PIN mới gồm 6 số', kind: 'pin' },
      { id: 'confirmPin', label: 'Nhập lại PIN mới', kind: 'pin' },
    ],
    notice: 'Bàn phím mẫu chỉ ghi nhận số lần chạm, không lưu hoặc gửi các chữ số PIN.',
    action: 'Tạo PIN',
  },
  change: {
    title: 'Đổi mã PIN',
    description: 'Khung xác minh PIN cũ rồi thiết lập PIN mới.',
    fields: [
      { id: 'oldPin', label: 'PIN hiện tại', kind: 'pin' },
      { id: 'newPin', label: 'PIN mới', kind: 'pin' },
      { id: 'confirmNewPin', label: 'Nhập lại PIN mới', kind: 'pin' },
    ],
    action: 'Đổi PIN',
  },
  verify: {
    title: 'Nhập PIN xác thực',
    description: 'Khung bottom sheet xác thực tiền và người nhận.',
    rows: [{ label: 'Giao dịch minh họa', value: 'Chuyển 60.000 ₫ cho TRẦN V** BÌNH' }],
    fields: [{ id: 'pin', label: 'PIN gồm 6 số', kind: 'pin' }],
    notice: 'Số lần còn lại và thời gian khóa lấy từ backend. Không tạo hoặc lưu transaction token trong fixture.',
    action: 'Xác thực PIN',
  },
  devices: {
    title: 'Thiết bị đã đăng nhập',
    description: 'Vị trí dự kiến cho quản lý phiên thiết bị.',
    notice: 'Chưa có contract quản lý thiết bị được chốt. Không dùng danh sách giả để cho rằng đã hỗ trợ thu hồi phiên từ xa.',
    emptyMessage: 'Chưa kết nối dữ liệu thiết bị.',
  },
}

export const pinViews = [
  { id: 'setup', label: 'Tạo PIN' },
  { id: 'change', label: 'Đổi PIN' },
  { id: 'verify', label: 'Nhập PIN giao dịch' },
  { id: 'devices', label: 'Thiết bị (chờ contract)' },
] as const satisfies readonly { id: PinView; label: string }[]

export const pinUi = {
  setupSteps: ['Nhập PIN mới', 'Xác nhận PIN mới'],
  changeSteps: ['Nhập PIN hiện tại', 'Nhập PIN mới', 'Xác nhận PIN mới'],
  digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'],
  states: [
    { value: 'input', label: 'Đang nhập', title: 'Nhập mã PIN gồm 6 số', message: 'Chỉ dùng PIN mẫu, không nhập mã PIN thật.', tone: 'neutral' },
    { value: 'sending', label: 'Đang gửi', title: 'Đang xác thực mã PIN', message: 'Trạng thái gửi minh họa. Không gọi xác thực thật.', tone: 'warning' },
    { value: 'wrong', label: 'Sai PIN', title: 'Mã PIN không đúng', message: 'Thông báo sai PIN minh họa; số lần còn lại cần nhận từ máy chủ.', tone: 'error' },
    { value: 'mismatch', label: 'Không khớp', title: 'PIN xác nhận không khớp', message: 'Kịch bản minh họa, không đối chiếu hoặc lưu mã PIN thật.', tone: 'error' },
    { value: 'locked', label: 'Bị khóa', title: 'Mã PIN đang bị khóa', message: 'Thời gian khóa thực tế cần được cung cấp bởi máy chủ.', tone: 'error' },
    { value: 'expired', label: 'Hết hạn', title: 'Phiên xác nhận đã hết hạn', message: 'Kiểm tra trạng thái giao dịch trước khi thực hiện lại.', tone: 'warning' },
    { value: 'offline', label: 'Lỗi mạng', title: 'Không thể kết nối', message: 'Chưa xác định được kết quả, không gửi giao dịch mới.', tone: 'error' },
    { value: 'success', label: 'Thành công mẫu', title: 'Đã hoàn tất bước mẫu', message: 'Chưa tạo, đổi hoặc xác thực mã PIN thật.', tone: 'success' },
  ] satisfies PreviewVariant[],
}

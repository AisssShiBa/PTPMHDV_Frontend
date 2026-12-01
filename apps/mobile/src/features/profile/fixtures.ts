import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewVariant } from '../../lib/previewTypes'
import type { ProfileView, ProfileSnapshot } from './types'

export const profileFixture: ProfileSnapshot = { id: '88888888-8888-4888-8888-888888888888', authUserId: '22222222-2222-4222-8222-222222222222', fullName: 'Nguyễn Văn An (mẫu)', email: 'an@example.com', phone: null, address: null, kycStatus: 'PENDING', kycTier: 0, hasKycDocument: true }

export const profilePages: Record<ProfileView, ScaffoldPage> = {
  "account": {
    "title": "Tôi / Hồ sơ",
    "description": "Khung thông tin cá nhân, cấp KYC và cài đặt.",
    "fields": [
      {
        "id": "fullName",
        "label": "Họ tên",
        "placeholder": "Nguyễn Văn An"
      },
      {
        "id": "phone",
        "label": "Số điện thoại",
        "kind": "phone"
      },
      {
        "id": "address",
        "label": "Địa chỉ"
      }
    ],
    "rows": [
      {
        "label": "Email mẫu",
        "value": "an@example.com"
      },
      {
        "label": "KYC mẫu",
        "value": "Cấp 0 · Đang chờ duyệt"
      },
      {
        "label": "Hạn mức Cấp 0",
        "value": "200.000/lần · 500.000/ngày · 2.000.000/tháng"
      }
    ],
    "action": "Lưu hồ sơ"
  },
  "kyc": {
    "title": "Xác minh danh tính",
    "description": "Khung gửi hai mặt giấy tờ và theo dõi kết quả duyệt.",
    "fields": [
      {
        "id": "idNumber",
        "label": "Số giấy tờ"
      }
    ],
    "rows": [
      {
        "label": "Ảnh mặt trước",
        "value": "Chưa chọn ảnh"
      },
      {
        "label": "Ảnh mặt sau",
        "value": "Chưa chọn ảnh"
      },
      {
        "label": "Định dạng",
        "value": "JPEG/PNG, tối đa 5 MiB mỗi ảnh"
      }
    ],
    "notice": "Camera/thư viện và upload chưa được nối. Các trạng thái cần có: chưa nộp, đang gửi, chờ duyệt, từ chối, đã duyệt.",
    "action": "Gửi hồ sơ KYC"
  }
}

export const profileViews = [
  {
    "id": "account",
    "label": "Tôi / Hồ sơ"
  },
  {
    "id": "kyc",
    "label": "Xác minh KYC"
  }
] as const satisfies readonly { id: ProfileView; label: string }[]

export const profileUi = {
  email: 'an@demo.vn',
  maskedPhone: '0987***654',
  tierCards: [
    { value: '0', label: 'Cấp 0', description: 'Mới đăng ký tài khoản bằng email', perTransfer: '200.000 ₫', daily: '500.000 ₫', monthly: '2.000.000 ₫' },
    { value: '1', label: 'Cấp 1', description: 'Đã xác minh giấy tờ / KYC cơ bản', perTransfer: '10.000.000 ₫', daily: '20.000.000 ₫', monthly: '100.000.000 ₫' },
    { value: '2', label: 'Cấp 2', description: 'Hạn mức cao nhất hệ thống', perTransfer: '50.000.000 ₫', daily: '100.000.000 ₫', monthly: '500.000.000 ₫' },
  ],
  name: profileFixture.fullName ?? 'Người dùng mẫu',
  initial: { fullName: profileFixture.fullName ?? '', phone: '', address: '' },
  tiers: [
    { label: 'Cấp 0 · Hiện tại', value: '200.000/lần · 500.000/ngày · 2.000.000/tháng' },
    { label: 'Cấp 1 · Xác minh cơ bản', value: '10.000.000/lần · 20.000.000/ngày · 100.000.000/tháng' },
    { label: 'Cấp 2 · Phê duyệt nâng cao', value: '50.000.000/lần · 100.000.000/ngày · 500.000.000/tháng' },
  ],
  uploadSides: [{ value: 'front', label: 'Ảnh mặt trước' }, { value: 'back', label: 'Ảnh mặt sau' }],
  kyc: [
    { value: 'draft', label: 'Chưa nộp', title: 'Chuẩn bị hồ sơ KYC', message: 'Cần số giấy tờ và hai ảnh JPEG/PNG, tối đa 5 MiB mỗi ảnh.', tone: 'neutral' },
    { value: 'ready', label: 'Đủ hai ảnh mẫu', title: 'Hồ sơ mẫu sẵn sàng', message: 'Hai ô ảnh bên dưới chỉ là minh họa, chưa tải tệp từ thiết bị.', tone: 'neutral' },
    { value: 'sending', label: 'Đang gửi', title: 'Đang gửi hồ sơ', message: 'Mô phỏng trạng thái gửi. Không tải ảnh thật.', tone: 'warning' },
    { value: 'pending', label: 'Chờ duyệt', title: 'Hồ sơ đang chờ duyệt', message: 'Quản trị viên xem xét hồ sơ. Chưa có thời gian duyệt được cam kết.', tone: 'warning' },
    { value: 'rejected', label: 'Từ chối', title: 'Hồ sơ bị từ chối', message: 'Lý do mẫu: ảnh mặt sau bị lóa. Chuẩn bị ảnh rõ hơn trước khi nộp lại.', tone: 'error' },
    { value: 'approved', label: 'Đã duyệt', title: 'Hồ sơ đã được duyệt', message: 'Trạng thái minh họa sau phê duyệt; chưa thay đổi cấp tài khoản thật.', tone: 'success' },
    { value: 'file-error', label: 'Lỗi tệp', title: 'Tệp không hợp lệ', message: 'Chỉ hỗ trợ JPEG/PNG và tối đa 5 MiB mỗi ảnh.', tone: 'error' },
    { value: 'permission', label: 'Lỗi quyền', title: 'Chưa có quyền truy cập ảnh', message: 'Camera và thư viện ảnh chưa được nối trong bản giao diện.', tone: 'warning' },
  ] satisfies PreviewVariant[],
}

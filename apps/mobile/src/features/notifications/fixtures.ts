import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { NotificationsView, NotificationSnapshot } from './types'

export const notificationsFixture: NotificationSnapshot = { notifications: [{ id: '99999999-9999-4999-8999-999999999999', userId: '22222222-2222-4222-8222-222222222222', type: 'PAYMENT_SUCCESS', message: 'Giao dịch chuyển tiền mẫu thành công.', read: false, createdAt: '2026-11-27T03:42:00Z' }], unreadCount: 1, pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } }

notificationsFixture.notifications.push(
  { id: '99999999-9999-4999-8999-999999999991', userId: '22222222-2222-4222-8222-222222222222', type: 'KYC_APPROVED', message: 'Hồ sơ KYC đã được duyệt, tài khoản lên Cấp 1.', read: false, createdAt: '2026-11-27T02:42:00Z' },
  { id: '99999999-9999-4999-8999-999999999992', userId: '22222222-2222-4222-8222-222222222222', type: 'PAYMENT_SUCCESS', message: 'Thanh toán thành công 65.000 ₫ tại Highlands · Bàn 12.', read: true, createdAt: '2026-11-26T03:42:00Z' },
  { id: '99999999-9999-4999-8999-999999999993', userId: '22222222-2222-4222-8222-222222222222', type: 'CASHOUT_RELEASED', message: 'Giải tỏa khoản giữ tiền của phiên rút. Kiểm tra trạng thái trong lịch sử giao dịch.', read: true, createdAt: '2026-11-25T03:42:00Z' },
)
notificationsFixture.unreadCount = 2
notificationsFixture.pagination.total = 4

export const notificationsPages: Record<NotificationsView, ScaffoldPage> = {
  "list": {
    "title": "Thông báo",
    "description": "Khung danh sách, chưa đọc/đã đọc và phân trang.",
    "rows": [
      {
        "label": "Chưa đọc (mẫu)",
        "value": "1"
      }
    ],
    "items": [
      {
        "id": "notice-example",
        "title": "Chuyển tiền mẫu thành công",
        "detail": "Chưa đọc · 27/11/2026"
      }
    ],
    "notice": "Hook lấy số thông báo thật hiện có vẫn được giữ riêng. Khung này chưa nối realtime hoặc push hệ điều hành.",
    "action": "Đánh dấu tất cả đã đọc",
    "emptyMessage": "Bạn chưa có thông báo."
  }
}

export const notificationsViews = [
  {
    "id": "list",
    "label": "Thông báo"
  }
] as const satisfies readonly { id: NotificationsView; label: string }[]

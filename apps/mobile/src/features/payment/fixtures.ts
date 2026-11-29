import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewChoice, PreviewVariant } from '../../lib/previewTypes'
import { formatVnd } from '../../lib/money'
import type { PaymentView, PaymentSnapshot } from './types'

export const paymentFixture: PaymentSnapshot = {
  recipient: { authUserId: '44444444-4444-4444-8444-444444444444', maskedName: 'TRẦN V** BÌNH' },
  quote: { amount: '60000', fee: '0', expiresAt: '2026-11-27T03:47:00Z' },
  payment: { id: '55555555-5555-4555-8555-555555555555', status: 'SUCCESS', amount: '60000', fee: '0', note: 'Tiền ăn trưa (mẫu)', createdAt: '2026-11-27T03:42:00Z' },
}

export const paymentPages: Record<PaymentView, ScaffoldPage> = {
  "transfer": {
    "title": "Chuyển tiền",
    "description": "Bước 1: tìm người nhận và nhập số tiền.",
    "fields": [
      {
        "id": "recipient",
        "label": "Email hoặc số điện thoại FinVault",
        "placeholder": "Nhập chính xác thông tin người nhận"
      },
      {
        "id": "amount",
        "label": "Số tiền (VND)",
        "kind": "amount"
      },
      {
        "id": "note",
        "label": "Lời nhắn"
      }
    ],
    "notice": "Số tiền giữ dạng chuỗi. Tên người nhận thật lấy từ kết quả tra cứu được che một phần.",
    "action": "Lấy báo giá"
  },
  "quote": {
    "title": "Xác nhận chuyển tiền",
    "description": "Bước 2: kiểm tra người nhận, tiền và phí.",
    "rows": [
      {
        "label": "Người nhận mẫu",
        "value": "TRẦN V** BÌNH"
      },
      {
        "label": "Số tiền",
        "value": formatVnd(paymentFixture.quote.amount)
      },
      {
        "label": "Phí mẫu",
        "value": formatVnd(paymentFixture.quote.fee)
      },
      {
        "label": "Lời nhắn",
        "value": "Tiền ăn trưa"
      }
    ],
    "notice": "Báo giá và thời hạn thật phải lấy từ backend; không dùng thời gian mẫu làm phiên thật.",
    "action": "Tạo giao dịch"
  },
  "confirm": {
    "title": "Xác thực giao dịch",
    "description": "Bước 3: nối xác thực PIN trước khi xác nhận.",
    "rows": [
      {
        "label": "Số tiền mẫu",
        "value": formatVnd(paymentFixture.quote.amount)
      },
      {
        "label": "Người nhận",
        "value": "TRẦN V** BÌNH"
      }
    ],
    "notice": "Token giao dịch dùng một lần; kết quả chưa rõ phải tra cứu cùng giao dịch.",
    "action": "Xác nhận bằng PIN"
  },
  "result": {
    "title": "Kết quả / biên lai",
    "description": "Khung thành công, đang xử lý, thất bại và chưa rõ kết quả.",
    "rows": [
      {
        "label": "Trạng thái minh họa",
        "value": "Thành công"
      },
      {
        "label": "Số tiền",
        "value": formatVnd(paymentFixture.quote.amount)
      },
      {
        "label": "Mã mẫu",
        "value": "DEMO-P2P-001"
      }
    ],
    "notice": "Đây là biên lai minh họa. Khi timeout không tự kết luận thất bại hoặc gửi giao dịch mới.",
    "action": "Kiểm tra trạng thái"
  }
}

export const paymentViews = [
  {
    "id": "transfer",
    "label": "Nhập chuyển tiền"
  },
  {
    "id": "quote",
    "label": "Xác nhận báo giá"
  },
  {
    "id": "confirm",
    "label": "Xác thực giao dịch"
  },
  {
    "id": "result",
    "label": "Kết quả / biên lai"
  }
] as const satisfies readonly { id: PaymentView; label: string }[]

export const paymentUi = {
  receiptRows: [{ label: 'Mã giao dịch', value: 'DEMO-P2P-001' }, { label: 'Thời gian tạo', value: '10:42 · 27/11/2026' }, { label: 'Đơn vị thụ hưởng', value: paymentFixture.recipient.maskedName }, { label: 'Phương thức', value: 'Ví điện tử FinVault' }, { label: 'Phí giao dịch', value: '0 ₫' }],
  quoteAmount: formatVnd(paymentFixture.quote.amount),
  feeLabel: formatVnd(paymentFixture.quote.fee),
  formStates: [
    { value: 'ready', label: 'Hợp lệ mẫu', title: 'Nhập người nhận và số tiền', message: 'Bản mẫu chưa kiểm tra tài khoản hoặc số dư thật.', tone: 'neutral' },
    { value: 'amount', label: 'Sai số tiền', title: 'Số tiền chưa hợp lệ', message: 'Số tiền phải là số nguyên dương (kịch bản mẫu).', tone: 'error' },
    { value: 'balance', label: 'Thiếu số dư', title: 'Số dư khả dụng không đủ', message: 'Kiểm tra số dư và tiền đang giữ trước khi xác nhận thật.', tone: 'warning' },
    { value: 'limit', label: 'Vượt hạn mức', title: 'Vượt hạn mức giao dịch', message: 'Hạn mức theo cấp được kiểm tra khi nối nghiệp vụ thật.', tone: 'warning' },
    { value: 'quoting', label: 'Đang báo giá', title: 'Đang lấy báo giá', message: 'Trạng thái lấy phí minh họa, không có yêu cầu mạng.', tone: 'neutral' },
  ] satisfies PreviewVariant[],
  merchantRows: [{ label: 'Điểm thanh toán mẫu', value: 'Highlands · Bàn 12' }, { label: 'Số tiền mẫu', value: '65.000 ₫' }, { label: 'Trạng thái minh họa', value: 'Thành công' }],
  initial: { recipient: 'binh@example.com', amount: '60000', note: 'Tiền ăn trưa (mẫu)' },
  source: [{ label: 'Nguồn tiền', value: 'Ví cá nhân FinVault' }, { label: 'Khả dụng mẫu', value: '1.250.000 ₫' }],
  recipientName: paymentFixture.recipient.maskedName,
  amounts: ['50000', '100000', '200000', '500000'].map((value) => ({ value, label: formatVnd(value) })),
  lookup: [
    { value: 'found', label: 'Tìm thấy', detail: 'Người nhận mẫu' },
    { value: 'searching', label: 'Đang tìm' }, { value: 'missing', label: 'Không tìm thấy' },
    { value: 'limited', label: 'Giới hạn tra cứu' },
  ] satisfies PreviewChoice[],
  quotes: [
    { value: 'valid', label: 'Hợp lệ', detail: 'Báo giá minh họa' },
    { value: 'expired', label: 'Hết hạn' }, { value: 'changed', label: 'Phí thay đổi' },
  ] satisfies PreviewChoice[],
  results: [
    { value: 'success', label: 'Thành công', title: 'Giao dịch thành công', message: 'Biên lai điện tử FinVault · Mô phỏng', tone: 'success', amount: '−60.000 ₫' },
    { value: 'pending', label: 'Đang xử lý', title: 'Giao dịch đang xử lý', message: 'Chờ trạng thái xác nhận. Không thực hiện lại khi kết quả chưa rõ.', tone: 'warning', amount: '60.000 ₫' },
    { value: 'failed', label: 'Thất bại', title: 'Giao dịch không thành công', message: 'Kiểm tra lịch sử và trạng thái số dư trước khi thực hiện lại.', tone: 'error', amount: '60.000 ₫' },
    { value: 'unknown', label: 'Chưa rõ kết quả', title: 'Chưa xác định kết quả', message: 'Không gửi giao dịch mới. Kiểm tra lại trạng thái của yêu cầu hiện tại.', tone: 'neutral', amount: '60.000 ₫' },
  ] satisfies PreviewVariant[],
}

export const merchantResults = paymentUi.results.map((item) => ({ ...item, amount: item.value === 'success' ? '−65.000 ₫' : '65.000 ₫' }))

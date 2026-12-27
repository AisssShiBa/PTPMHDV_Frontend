import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewVariant } from '../../lib/previewTypes'
import { formatVnd } from '../../lib/money'
import type { UtilitiesView, UtilitySnapshot } from './types'

export const utilitiesFixture: UtilitySnapshot = { orderId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', type: 'TELCO_TOPUP', status: 'PROVIDER_PENDING', amount: '50000', discountAmount: '1500', target: '0987000000', providerCode: null, providerRef: null, paymentId: null, failureReason: null, createdAt: '2026-11-27T03:42:00Z', updatedAt: '2026-11-27T03:42:00Z' }

export const utilitiesPages: Record<UtilitiesView, ScaffoldPage> = {
  "travel": {
    "title": "Đặt vé Tàu, Xe & Xem phim",
    "description": "Đặt vé mô phỏng: chọn tuyến, chọn ghế trực tiếp và áp dụng mã ưu đãi.",
    "fields": [],
    "rows": [
      {
        "label": "Dịch vụ",
        "value": "Vé xe buýt, tàu hỏa, xem phim"
      }
    ],
    "action": "Thanh toán và nhập PIN"
  },
  "phone": {
    "title": "Nạp điện thoại",
    "description": "Nhà mạng mô phỏng. Khung chọn mệnh giá và xác nhận.",
    "fields": [
      {
        "id": "phone",
        "label": "Số điện thoại",
        "kind": "phone",
        "hint": "Hỗ trợ 0… hoặc +84…"
      },
      {
        "id": "amount",
        "label": "Mệnh giá (VND)",
        "kind": "amount",
        "hint": "10.000, 20.000, 50.000, 100.000, 200.000 hoặc 500.000 ₫."
      }
    ],
    "rows": [
      {
        "label": "Mệnh giá minh họa",
        "value": formatVnd(utilitiesFixture.amount)
      },
      {
        "label": "Chiết khấu 3%",
        "value": formatVnd(utilitiesFixture.discountAmount)
      },
      {
        "label": "Thực trả minh họa",
        "value": "48.500 ₫"
      }
    ],
    "action": "Thanh toán và nhập PIN"
  },
  "bill": {
    "title": "Thanh toán hóa đơn",
    "description": "Nhà cung cấp và hóa đơn mô phỏng.",
    "fields": [
      {
        "id": "provider",
        "label": "Nhà cung cấp",
        "placeholder": "EVN / nhà cung cấp được backend hỗ trợ"
      },
      {
        "id": "customerCode",
        "label": "Mã khách hàng / hợp đồng"
      }
    ],
    "notice": "Tra cứu trước để lấy số tiền từ backend; không cho nhập đè số tiền hóa đơn.",
    "action": "Tra cứu hóa đơn"
  },
  "result": {
    "title": "Kết quả tiện ích",
    "description": "Khung xử lý nhà cung cấp, thất bại và hoàn tiền.",
    "rows": [
      {
        "label": "Đơn hàng mẫu",
        "value": "DEMO-UTILITY-001"
      },
      {
        "label": "Trạng thái mẫu",
        "value": "Chờ nhà cung cấp"
      },
      {
        "label": "Số tiền thực trả mẫu",
        "value": "48.500 ₫"
      }
    ],
    "notice": "Chỉ báo đã hoàn tiền khi trạng thái REFUNDED được backend xác nhận. Không cam kết thời gian hoàn trả.",
    "action": "Kiểm tra trạng thái đơn"
  }
}

export const billResultRows = [{ label: 'Nhà cung cấp mẫu', value: 'EVN (mô phỏng)' }, { label: 'Số tiền hóa đơn mẫu', value: '352.000 ₫' }, { label: 'Trạng thái mẫu', value: 'Chờ xác nhận' }]

export const utilitiesViews = [
  {
    "id": "phone",
    "label": "Nạp điện thoại"
  },
  {
    "id": "bill",
    "label": "Hóa đơn"
  },
  {
    "id": "result",
    "label": "Kết quả tiện ích"
  }
] as const satisfies readonly { id: UtilitiesView; label: string }[]

export const utilitiesUi = {
  available: '1.250.000 ₫',
  billAmount: '352.000 ₫',
  phoneStates: [
    { value: 'ready', label: 'Sẵn sàng', title: 'Nạp điện thoại mô phỏng', message: 'Chọn số điện thoại và mệnh giá để xem giao diện.', tone: 'neutral' },
    { value: 'phone', label: 'Sai số điện thoại', title: 'Số điện thoại chưa hợp lệ', message: 'Hỗ trợ số di động Việt Nam dạng 0… hoặc +84… (mẫu).', tone: 'error' },
    { value: 'balance', label: 'Thiếu số dư', title: 'Số dư khả dụng không đủ', message: 'Số tiền thực trả vượt số dư khả dụng (kịch bản mẫu).', tone: 'warning' },
    { value: 'limit', label: 'Vượt hạn mức', title: 'Vượt hạn mức ngày', message: 'Cần kiểm tra hạn mức khi kết nối nghiệp vụ thật.', tone: 'warning' },
  ] satisfies PreviewVariant[],
  prices: [
    { value: '10000', label: '10.000 ₫', paidLabel: '9.700 ₫' },
    { value: '20000', label: '20.000 ₫', paidLabel: '19.400 ₫' },
    { value: '50000', label: '50.000 ₫', paidLabel: '48.500 ₫' },
    { value: '100000', label: '100.000 ₫', paidLabel: '97.000 ₫' },
    { value: '200000', label: '200.000 ₫', paidLabel: '194.000 ₫' },
    { value: '500000', label: '500.000 ₫', paidLabel: '485.000 ₫' },
  ],
  initial: { phone: utilitiesFixture.target, amount: utilitiesFixture.amount, provider: 'EVN', customerCode: 'DEMO-EVN-001' },
  carriers: [{ value: 'viettel', label: 'Viettel' }, { value: 'mobi', label: 'Mobifone' }, { value: 'vina', label: 'Vinaphone' }],
  amounts: ['10000', '20000', '50000', '100000', '200000', '500000'].map((value) => ({ value, label: formatVnd(value) })),
  providers: [{ value: 'EVN', label: 'Điện' }, { value: 'WATER', label: 'Nước' }, { value: 'INTERNET', label: 'Internet' }],
  billRows: [{ label: 'Khách hàng', value: 'NGUYỄN VĂN AN (Mô phỏng)' }, { label: 'Địa chỉ', value: '124 Nguyễn Huệ, P. Bến Nghé, Q.1' }, { label: 'Nhà cung cấp', value: 'Điện lực TP.HCM (EVN Mô phỏng)' }, { label: 'Kỳ hóa đơn', value: 'Tháng 11/2026' }, { label: 'Số tiền cần thanh toán', value: '352.000 ₫' }],
  billStates: [
    { value: 'due', label: 'Cần thanh toán', title: 'Hóa đơn mẫu cần thanh toán', message: 'Thông tin minh họa, không phải kết quả tra cứu mã bạn vừa nhập.', tone: 'neutral' },
    { value: 'none', label: 'Không nợ', title: 'Không có hóa đơn cần trả', message: 'Trạng thái kỳ cước không có khoản cần thanh toán (mẫu).', tone: 'success' },
    { value: 'missing', label: 'Sai mã', title: 'Không tìm thấy khách hàng', message: 'Kiểm tra lại mã khách hàng và nhà cung cấp.', tone: 'error' },
    { value: 'provider-error', label: 'Lỗi đối tác', title: 'Chưa kết nối được nhà cung cấp', message: 'Kiểm tra lại trạng thái, không tự tạo thanh toán mới.', tone: 'error' },
    { value: 'paid', label: 'Đã thanh toán', title: 'Hóa đơn đã thanh toán', message: 'Kỳ cước đã được ghi nhận thanh toán (mẫu).', tone: 'success' },
    { value: 'balance', label: 'Thiếu số dư', title: 'Số dư không đủ', message: 'Số dư khả dụng không đủ để thanh toán (mẫu).', tone: 'warning' },
    { value: 'limit', label: 'Vượt hạn mức', title: 'Vượt hạn mức giao dịch', message: 'Hạn mức thực tế cần được xác nhận khi ghép nghiệp vụ.', tone: 'warning' },
  ] satisfies PreviewVariant[],
  results: [
    { value: 'pending', label: 'Đang xử lý', title: 'Chờ nhà cung cấp xác nhận', message: 'Không thanh toán lại trong khi chưa rõ kết quả.', tone: 'warning', amount: '48.500 ₫' },
    { value: 'success', label: 'Thành công', title: 'Dịch vụ đã hoàn tất', message: 'Kết quả tiện ích minh họa.', tone: 'success', amount: '48.500 ₫' },
    { value: 'failed', label: 'Thất bại', title: 'Dịch vụ không thành công', message: 'Kiểm tra trạng thái tiền và đơn hàng, không tự suy ra đã hoàn tiền.', tone: 'error', amount: '48.500 ₫' },
    { value: 'refunding', label: 'Chờ hoàn', title: 'Đang xử lý hoàn tiền', message: 'Chưa xác nhận tiền đã trở lại ví.', tone: 'warning', amount: '48.500 ₫' },
    { value: 'refunded', label: 'Đã hoàn tiền', title: 'Đã hoàn tiền vào ví (mẫu)', message: 'Chỉ được hiển thị trên luồng thật khi có trạng thái hoàn tiền được xác nhận.', tone: 'success', amount: '+48.500 ₫' },
  ] satisfies PreviewVariant[],
}

export const billResults = utilitiesUi.results.map((item) => ({ ...item, amount: item.value === 'refunded' ? '+352.000 ₫' : '352.000 ₫' }))

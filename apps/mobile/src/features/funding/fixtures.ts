import type { ScaffoldPage } from '../../lib/featureScaffold'
import type { PreviewVariant } from '../../lib/previewTypes'
import { formatVnd } from '../../lib/money'
import type { FundingView, FundingSnapshot } from './types'

export const fundingFixture: FundingSnapshot = {
  topup: { id: '66666666-6666-4666-8666-666666666666', amount: '100000', code: 'DEMO-TOPUP-001', status: 'PENDING', expiresAt: '2026-11-27T04:00:00Z' },
  cashout: { id: '77777777-7777-4777-8777-777777777777', amount: '500000', destination: 'SimBank •••• 5678 (mô phỏng)', status: 'PAYOUT_PENDING', failureReason: null },
}

export const fundingPages: Record<FundingView, ScaffoldPage> = {
  "topup": {
    "title": "Nạp tiền",
    "description": "VNPAY Sandbox. Khung nhập tiền và mở cổng thanh toán.",
    "fields": [
      {
        "id": "amount",
        "label": "Số tiền nạp (VND)",
        "kind": "amount",
        "hint": "Từ 10.000 đến 100.000.000 ₫ · VNPAY Sandbox"
      }
    ],
    "action": "Tiếp tục tới VNPAY"
  },
  "topup-result": {
    "title": "Kết quả nạp tiền",
    "description": "Khung chờ xác nhận, thành công, thất bại và hết hạn.",
    "rows": [
      {
        "label": "Số tiền mẫu",
        "value": formatVnd(fundingFixture.topup.amount)
      },
      {
        "label": "Trạng thái mẫu",
        "value": "Chờ xác nhận"
      },
      {
        "label": "Cổng thanh toán",
        "value": "VNPAY Sandbox"
      }
    ],
    "notice": "Return/deep link không chứng minh tiền đã được cộng; cần tra cứu trạng thái backend.",
    "action": "Kiểm tra trạng thái nạp"
  },
  "cashout": {
    "title": "Rút tiền mô phỏng",
    "description": "Khung tạo yêu cầu rút tới nơi nhận thử nghiệm.",
    "fields": [
      {
        "id": "amount",
        "label": "Số tiền rút (VND)",
        "kind": "amount"
      },
      {
        "id": "destination",
        "label": "Nơi nhận mô phỏng",
        "placeholder": "SimBank / thông tin nhận thử nghiệm"
      }
    ],
    "notice": "Không liên kết ngân hàng thật. Số tiền là số nguyên dương và phải qua kiểm tra số dư/hạn mức.",
    "action": "Tiếp tục rút tiền"
  },
  "cashout-result": {
    "title": "Trạng thái rút tiền",
    "description": "Khung tạo yêu cầu → giữ tiền → chờ chi trả → kết quả.",
    "rows": [
      {
        "label": "Số tiền mẫu",
        "value": formatVnd(fundingFixture.cashout.amount)
      },
      {
        "label": "Nơi nhận",
        "value": "SimBank •••• 5678 (mô phỏng)"
      },
      {
        "label": "Trạng thái mẫu",
        "value": "Chờ chi trả"
      }
    ],
    "notice": "Giải tỏa khoản giữ và hoàn tiền đã ghi sổ là hai trạng thái khác nhau; hiển thị theo backend.",
    "action": "Kiểm tra trạng thái rút"
  }
}

export const fundingViews = [
  {
    "id": "topup",
    "label": "Nạp VNPAY"
  },
  {
    "id": "topup-result",
    "label": "Kết quả nạp"
  },
  {
    "id": "cashout",
    "label": "Rút tiền"
  },
  {
    "id": "cashout-result",
    "label": "Trạng thái rút"
  }
] as const satisfies readonly { id: FundingView; label: string }[]

export const fundingUi = {
  topupReceipt: [{ label: 'Mã giao dịch', value: fundingFixture.topup.code }, { label: 'Thời gian gửi yêu cầu', value: '14:28 · 27/11/2026' }, { label: 'Cổng thanh toán', value: 'VNPAY Sandbox' }],
  cashoutReceipt: [{ label: 'Mã lệnh rút', value: 'DEMO-CASHOUT-001' }, { label: 'Ngân hàng nhận', value: 'Ngân hàng Thử nghiệm SimBank' }, { label: 'Tài khoản nhận', value: '•••• 5678 · AN NGUYỄN' }, { label: 'Phí giao dịch', value: '0 ₫ (Miễn phí thử nghiệm)' }, { label: 'Thời gian khởi tạo', value: '14:32 · 27/11/2026' }],
  payoutBalances: {
    creating: [{ label: 'Số dư khả dụng', value: '1.250.000 ₫' }, { label: 'Khoản tạm giữ lệnh rút', value: '0 ₫' }],
    held: [{ label: 'Số dư khả dụng', value: '750.000 ₫' }, { label: 'Khoản tạm giữ lệnh rút', value: '500.000 ₫' }],
    pending: [{ label: 'Số dư khả dụng', value: '750.000 ₫' }, { label: 'Khoản tạm giữ lệnh rút', value: '500.000 ₫' }],
    success: [{ label: 'Số dư khả dụng', value: '750.000 ₫' }, { label: 'Khoản tạm giữ lệnh rút', value: '0 ₫' }],
    released: [{ label: 'Số dư khả dụng', value: '1.250.000 ₫' }, { label: 'Khoản tạm giữ lệnh rút', value: '0 ₫' }],
  } satisfies Record<string, { label: string; value: string }[]>,
  available: '1.250.000 ₫',
  cashoutSummary: [{ label: 'Số tiền rút', value: '500.000 ₫' }, { label: 'Phí giao dịch', value: '0 ₫' }, { label: 'Tổng trừ ví FinVault', value: '500.000 ₫' }],
  formStates: [
    { value: 'ready', label: 'Sẵn sàng', title: 'Yêu cầu nạp/rút mẫu', message: 'Nhập số tiền để xem giao diện. Không tạo yêu cầu thật.', tone: 'neutral' },
    { value: 'invalid', label: 'Sai số tiền', title: 'Số tiền chưa hợp lệ', message: 'Kiểm tra lại số tiền trước khi tiếp tục (mẫu).', tone: 'error' },
    { value: 'balance', label: 'Thiếu số dư', title: 'Số dư khả dụng không đủ', message: 'Trạng thái minh họa khi không đủ tiền để rút.', tone: 'warning' },
    { value: 'limit', label: 'Vượt hạn mức', title: 'Vượt hạn mức giao dịch', message: 'Hạn mức còn lại cần được nhận từ hệ thống khi ghép nghiệp vụ.', tone: 'warning' },
    { value: 'sending', label: 'Đang tạo lệnh', title: 'Đang tạo yêu cầu', message: 'Trạng thái gửi minh họa. Không mở cổng thanh toán hoặc chuyển tiền.', tone: 'neutral' },
  ] satisfies PreviewVariant[],
  cashoutAmount: fundingFixture.cashout.amount,
  initial: { amount: '100000', destination: fundingFixture.cashout.destination ?? '' },
  source: [{ label: 'Ví FinVault cá nhân', value: '1.250.000 ₫ khả dụng (mẫu)' }],
  topupAmounts: ['50000', '100000', '500000', '2000000', '10000000'].map((value) => ({ value, label: formatVnd(value) })),
  cashoutAmounts: ['100000', '200000', '500000', '1000000'].map((value) => ({ value, label: formatVnd(value) })),
  payoutSteps: ['Tạo yêu cầu rút', 'Tạm giữ tiền trong ví', 'Chờ chi trả mô phỏng', 'Quyết toán hoặc giải tỏa'],
  topupResults: [
    { value: 'pending', label: 'Chờ xác nhận', title: 'Đang chờ xác nhận nạp tiền', message: 'Quay về từ cổng thanh toán chưa chứng minh tiền đã vào ví.', tone: 'warning', amount: '100.000 ₫' },
    { value: 'success', label: 'Thành công', title: 'Nạp tiền thành công', message: 'Biên nhận nạp VNPAY Sandbox minh họa.', tone: 'success', amount: '+100.000 ₫' },
    { value: 'failed', label: 'Thất bại', title: 'Nạp tiền không thành công', message: 'Kiểm tra trạng thái nếu tài khoản ngân hàng đã bị trừ tiền.', tone: 'error', amount: '100.000 ₫' },
    { value: 'expired', label: 'Hết hạn', title: 'Yêu cầu nạp đã hết hạn', message: 'Kiểm tra trạng thái yêu cầu trước khi tạo một yêu cầu khác.', tone: 'neutral', amount: '100.000 ₫' },
  ] satisfies PreviewVariant[],
  cashoutResults: [
    { value: 'creating', label: 'Tạo lệnh', title: 'Đang tạo yêu cầu rút', message: 'Màn minh họa khởi tạo lệnh rút tiền mô phỏng.', tone: 'neutral', amount: '500.000 ₫' },
    { value: 'held', label: 'Giữ tiền', title: 'Đang tạm giữ tiền', message: 'Khoản giữ khác với bút toán trừ tiền đã ghi sổ.', tone: 'warning', amount: '500.000 ₫' },
    { value: 'pending', label: 'Chờ chi trả', title: 'Chờ chi trả mô phỏng', message: 'Giữ nguyên mã yêu cầu khi kiểm tra trạng thái.', tone: 'warning', amount: '500.000 ₫' },
    { value: 'success', label: 'Thành công', title: 'Rút tiền thành công', message: 'Kết quả quyết toán minh họa, không chuyển tiền ngân hàng thật.', tone: 'success', amount: '−500.000 ₫' },
    { value: 'released', label: 'Giải tỏa', title: 'Rút thất bại · Giải tỏa khoản giữ', message: 'Giải tỏa tiền giữ không đồng nghĩa với hoàn một bút toán đã ghi sổ.', tone: 'error', amount: '500.000 ₫' },
  ] satisfies PreviewVariant[],
}

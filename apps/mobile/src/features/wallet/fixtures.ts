import type { ScaffoldPage } from '../../lib/featureScaffold'
import { formatVnd } from '../../lib/money'
import type { WalletView, WalletSnapshot } from './types'

export const walletFixture: WalletSnapshot = {
  wallet: { walletId: '11111111-1111-4111-8111-111111111111', userId: '22222222-2222-4222-8222-222222222222', balance: '1400000', heldBalance: '150000', availableBalance: '1250000', status: 'ACTIVE', kycTier: 2, dailyLimit: '100000000', dailyUsed: '300000', monthlyLimit: '500000000', monthlyUsed: '1250000' },
  ledger: { entries: [{ id: '33333333-3333-4333-8333-333333333333', type: 'P2P', direction: 'OUT', amount: '60000', balanceAfter: '1400000', description: 'Chuyển tiền mẫu', counterpartMasked: 'TRẦN V** BÌNH', createdAt: '2026-11-27T03:42:00Z' }], nextCursor: null },
}

walletFixture.ledger.entries.push(
  { id: '33333333-3333-4333-8333-333333333334', type: 'TOPUP', direction: 'IN', amount: '500000', balanceAfter: '1460000', description: 'Nạp VNPAY Sandbox', createdAt: '2026-11-27T02:15:00Z' },
  { id: '33333333-3333-4333-8333-333333333335', type: 'QR_PAYMENT', direction: 'OUT', amount: '65000', balanceAfter: '960000', description: 'Quét mã QR · Highlands', createdAt: '2026-11-26T11:42:00Z' },
  { id: '33333333-3333-4333-8333-333333333336', type: 'TELCO_TOPUP', direction: 'OUT', amount: '48500', balanceAfter: '1025000', description: 'Nạp ĐT Viettel', createdAt: '2026-11-26T09:10:00Z' },
)

export const walletUi = { greeting: 'Xin chào, An', initial: 'A', subtitle: 'Ví FinVault cá nhân' }

export const walletPages: Record<WalletView, ScaffoldPage> = {
  "overview": {
    "title": "Ví FinVault",
    "description": "Khung số dư, tiền giữ và hạn mức.",
    "rows": [
      {
        "label": "Số dư khả dụng",
        "value": formatVnd(walletFixture.wallet.availableBalance)
      },
      {
        "label": "Tiền đang giữ",
        "value": formatVnd(walletFixture.wallet.heldBalance)
      },
      {
        "label": "KYC",
        "value": "Cấp 2"
      },
      {
        "label": "Hạn mức ngày",
        "value": "100.000.000 ₫"
      }
    ],
    "notice": "Số dư khả dụng đã phản ánh tiền giữ; không trừ khoản giữ thêm lần nữa.",
    "action": "Chuyển tiền"
  },
  "history": {
    "title": "Lịch sử giao dịch",
    "description": "Khung danh sách tiền vào, tiền ra và phân trang.",
    "items": [
      {
        "id": "p2p-example",
        "title": "Chuyển cho TRẦN V** BÌNH",
        "detail": "27/11/2026 · Thành công (mẫu)",
        "amount": "−60.000 ₫"
      }
    ],
    "emptyMessage": "Chưa có giao dịch trong khoảng thời gian được chọn."
  },
  "detail": {
    "title": "Chi tiết giao dịch",
    "description": "Khung biên nhận và dữ liệu ghi sổ.",
    "rows": [
      {
        "label": "Loại giao dịch",
        "value": "Chuyển tiền cá nhân"
      },
      {
        "label": "Số tiền",
        "value": "60.000 ₫"
      },
      {
        "label": "Trạng thái mẫu",
        "value": "Thành công"
      },
      {
        "label": "Người nhận",
        "value": "TRẦN V** BÌNH"
      },
      {
        "label": "Phí",
        "value": "0 ₫"
      }
    ],
    "notice": "Số dư sau giao dịch chỉ hiển thị khi bản ghi cung cấp; không thay bằng số dư hiện tại."
  }
}

export const walletViews = [
  {
    "id": "overview",
    "label": "Trang chủ ví"
  },
  {
    "id": "history",
    "label": "Lịch sử giao dịch"
  },
  {
    "id": "detail",
    "label": "Chi tiết giao dịch",
    "recordId": walletFixture.ledger.entries[0]?.id
  }
] as const satisfies readonly { id: WalletView; label: string; recordId?: string }[]

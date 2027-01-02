import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Smartphone, XCircle } from 'lucide-react'

interface MobileTopupReturnBridgeProps {
  search: string
}

export function isPaymentReturnQuery(search: string): boolean {
  const params = new URLSearchParams(search)
  return (
    params.has('vnp_ResponseCode') ||
    params.has('vnp_TxnRef') ||
    params.has('orderCode') ||
    params.has('cancel')
  )
}

function buildAppDeepLink(search: string): string {
  const safeSearch = search.startsWith('?') ? search : ''
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return `intent://topup/result${safeSearch}#Intent;scheme=finvault;package=com.finvault.mobile;end`
  }
  return `finvault://topup/result${safeSearch}`
}

export function MobileTopupReturnBridge({ search }: MobileTopupReturnBridgeProps) {
  const params = new URLSearchParams(search)
  const vnpCode = params.get('vnp_ResponseCode')
  const txnRef = params.get('vnp_TxnRef')
  const isSuccess = vnpCode === '00'
  const deepLink = buildAppDeepLink(search)

  useEffect(() => {
    if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      window.location.href = deepLink
    }
  }, [deepLink])

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm text-center space-y-4">
        <div className="flex justify-center">
          {isSuccess ? (
            <CheckCircle2 className="h-14 w-14 text-emerald-600" />
          ) : (
            <XCircle className="h-14 w-14 text-amber-500" />
          )}
        </div>

        <h1 className="text-xl font-semibold">
          {isSuccess ? 'Thanh toán VNPAY thành công' : 'Đã ghi nhận kết quả thanh toán'}
        </h1>

        <p className="text-sm text-muted-foreground">
          {isSuccess
            ? 'Hệ thống đang chuyển bạn quay lại ứng dụng FinVault để cập nhật số dư ví.'
            : 'Vui lòng quay lại ứng dụng FinVault để kiểm tra trạng thái giao dịch.'}
        </p>

        {txnRef && (
          <p className="text-xs text-muted-foreground font-mono">
            Mã giao dịch: {txnRef}
          </p>
        )}

        <div className="pt-2 flex flex-col gap-3">
          <a
            href={deepLink}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
          >
            <Smartphone className="h-4 w-4" />
            Mở lại ứng dụng FinVault
          </a>

          <Link
            to="/sign-in"
            state={{ from: '/app/topup/result' + search }}
            className="text-xs text-muted-foreground underline hover:text-foreground"
          >
            Hoặc đăng nhập trên trình duyệt Web
          </Link>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  Wallet,
  Eye,
  EyeOff,
  Send,
  ArrowDownCircle,
  ArrowUpCircle,
  QrCode,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Receipt,
  Smartphone,
  Copy,
  Check,
  ChevronRight,
  CreditCard,
  AlertCircle,
  RefreshCw
} from 'lucide-react'
import { useAuthStore } from '@/features/auth'
import { VoucherDashboardBanner } from '@/features/voucher'
import { useWalletMe, useWalletLedger } from '../api/wallet.queries'
import { computeDashboardStats } from '../hooks/useDashboardOverview'
import { formatVnd, formatDateTime, parseVndToBigInt } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { EmptyState } from '@/components/common/EmptyState'
import { toast } from 'sonner'

export function WalletDashboard() {
  const { user } = useAuthStore()
  const [showBalance, setShowBalance] = useState(true)
  const [copied, setCopied] = useState(false)
  const [myQrOpen, setMyQrOpen] = useState(false)

  // Gọi API lấy số dư và hạn mức ví của chính người dùng (GET /api/wallets/me)
  const {
    data: wallet,
    isLoading: isWalletLoading,
    isError: isWalletError,
    refetch: refetchWallet
  } = useWalletMe()

  // Gọi API lấy vài giao dịch gần đây (GET /api/wallets/me/ledger?limit=5)
  const {
    data: ledgerData,
    isLoading: isLedgerLoading,
    isError: isLedgerError,
    refetch: refetchLedger
  } = useWalletLedger({ limit: 5 })

  // Tách nghiệp vụ Dashboard khỏi page: tính toán hạn mức thật, số dư khả dụng và biến động số dư
  const {
    rawBalance,
    heldBalance,
    hasHeldBalance,
    walletDisplayId,
    tier,
    hasDailyLimit,
    dailyLimitStr,
    dailyUsedStr,
    remainingDaily,
    dailyPercentUsed,
    hasMonthlyLimit,
    monthlyLimitStr,
    monthlyUsedStr,
    remainingMonthly,
    monthlyPercentUsed,
    recentTransactions
  } = computeDashboardStats({ wallet, user, ledgerData })

  const handleCopyWalletId = () => {
    navigator.clipboard.writeText(walletDisplayId)
    setCopied(true)
    toast.success('Đã sao chép số tài khoản FinVault')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* 1. WELCOME BANNER & KYC STATUS */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Xin chào, {user?.lastName ? `${user.lastName} ${user.firstName || ''}` : 'An Nguyễn'} 👋
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Chúc bạn một ngày quản lý tài chính an toàn và hiệu quả
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Badge
            variant="secondary"
            className="px-3 py-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-700 text-xs font-semibold gap-1.5"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Tài khoản Cấp {tier} ({tier > 0 ? 'Đã xác thực' : 'Chưa xác thực'})</span>
          </Badge>
          <Button asChild variant="outline" size="sm" className="text-xs font-semibold">
            <Link to="/app/profile">Xem hạn mức</Link>
          </Button>
        </div>
      </div>

      {/* 2. MAIN WALLET BALANCE CARD & STATS */}
      <div className="grid md:grid-cols-12 gap-6 items-stretch">
        {/* Thẻ Ví Chính */}
        <div className="md:col-span-7 lg:col-span-8">
          <div className="h-full rounded-2xl bg-gradient-to-br from-[#00685b] via-[#005046] to-[#04332c] text-white p-6 sm:p-8 shadow-xl relative overflow-hidden flex flex-col justify-between">
            {/* Ambient Circles Background */}
            <div className="absolute -right-16 -bottom-16 w-64 h-64 rounded-full bg-white/5 blur-2xl pointer-events-none" />
            <div className="absolute -left-10 -top-10 w-48 h-48 rounded-full bg-emerald-400/10 blur-xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Card Top Meta */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white backdrop-blur">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-xs font-medium text-white/70 block leading-tight">Ví điện tử cá nhân</span>
                    <span className="text-sm font-bold tracking-tight">FinVault Primary</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMyQrOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-lg border border-white/20 transition-colors cursor-pointer"
                    title="Hiển thị mã QR nhận tiền của tôi"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>QR của tôi</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyWalletId}
                    className="inline-flex items-center gap-1.5 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-lg border border-white/10 transition-colors cursor-pointer"
                    title="Bấm để sao chép số tài khoản"
                  >
                    <span className="max-w-[180px] truncate font-mono">STK: {walletDisplayId}</span>
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Balance Amount with 4 UI states */}
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-white/80">
                  <span>Số dư khả dụng</span>
                  <button
                    type="button"
                    onClick={() => setShowBalance(!showBalance)}
                    className="p-1 hover:text-white transition-colors cursor-pointer"
                    aria-label="Ẩn hoặc hiện số dư"
                  >
                    {showBalance ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {isWalletLoading ? (
                  <div className="h-10 w-48 bg-white/20 rounded-lg animate-pulse" />
                ) : isWalletError ? (
                  <div className="flex items-center gap-2 text-rose-300 text-sm">
                    <AlertCircle className="h-4 w-4" />
                    <span>Lỗi tải số dư</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => refetchWallet()}
                      className="h-7 text-xs text-white hover:bg-white/20 ml-2"
                    >
                      <RefreshCw className="h-3 w-3 mr-1" /> Thử lại
                    </Button>
                  </div>
                ) : (
                  <div className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                    {showBalance ? formatVnd(rawBalance) : '•••••••• ₫'}
                  </div>
                )}

                {hasHeldBalance && showBalance && (
                  <p className="text-xs text-amber-300 font-medium">
                    (Đang tạm giữ giao dịch: {formatVnd(heldBalance)})
                  </p>
                )}

                {showBalance && !isWalletLoading && parseVndToBigInt(rawBalance) === 0n && (
                  <p className="text-[11px] text-white/70 italic">
                    Số dư đang là 0 ₫. Bạn có thể nạp tiền để bắt đầu giao dịch.
                  </p>
                )}
              </div>
            </div>

            {/* Daily Limit Progress */}
            <div className="relative z-10 pt-6 mt-6 border-t border-white/15 space-y-2 text-xs text-white/80">
              <div className="flex items-center justify-between">
                <span>Hạn mức chuyển tiền hôm nay:</span>
                {hasDailyLimit ? (
                  <span className="font-semibold text-white">
                    Đã dùng {formatVnd(dailyUsedStr)} / {formatVnd(dailyLimitStr)}
                  </span>
                ) : (
                  <span className="font-semibold text-white/70">Chưa có dữ liệu</span>
                )}
              </div>
              {hasDailyLimit ? (
                <Progress value={dailyPercentUsed} className="h-1.5 bg-white/20" />
              ) : null}
            </div>
          </div>
        </div>

        {/* Thẻ Thống kê Hạn mức Ngày & Tháng thật từ API (không dùng số liệu hardcode) */}
        <div className="md:col-span-5 lg:col-span-4 flex flex-col justify-between gap-4">
          <Card className="flex-1 shadow-sm border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs">Hạn mức chuyển tiền hôm nay</CardDescription>
                <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <CardTitle className="text-lg font-bold text-foreground">
                {hasDailyLimit ? (
                  `${formatVnd(dailyUsedStr)} / ${formatVnd(dailyLimitStr)}`
                ) : (
                  <span className="text-sm font-normal text-muted-foreground">Chưa có dữ liệu</span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {hasDailyLimit ? (
                <>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Còn lại trong ngày:</span>
                    <span className="font-semibold text-foreground">{formatVnd(remainingDaily)}</span>
                  </div>
                  <Progress value={dailyPercentUsed} className="h-1.5" />
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Chưa cấu hình hạn mức giao dịch theo ngày</p>
              )}
            </CardContent>
          </Card>

          <Card className="flex-1 shadow-sm border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs">Hạn mức chuyển tiền tháng này</CardDescription>
                <div className="h-8 w-8 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <CreditCard className="h-4 w-4" />
                </div>
              </div>
              <CardTitle className="text-lg font-bold text-foreground">
                {hasMonthlyLimit ? (
                  `${formatVnd(monthlyUsedStr)} / ${formatVnd(monthlyLimitStr)}`
                ) : (
                  <span className="text-sm font-normal text-muted-foreground">Chưa có dữ liệu</span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {hasMonthlyLimit ? (
                <>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Còn lại trong tháng:</span>
                    <span className="font-semibold text-foreground">{formatVnd(remainingMonthly)}</span>
                  </div>
                  <Progress value={monthlyPercentUsed} className="h-1.5" />
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Chưa cấu hình hạn mức giao dịch theo tháng</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 2B. VOUCHER SHORTCUT BANNER */}
      <VoucherDashboardBanner />

      {/* 3. 4 QUICK ACTION BUTTONS */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Thao tác nhanh
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link
            to="/app/transfer"
            className="p-5 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-md transition-all group flex flex-col items-center text-center gap-3 cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
              <Send className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Chuyển tiền</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Tức thì, 0đ phí</p>
            </div>
          </Link>

          <Link
            to="/app/topup"
            className="p-5 rounded-2xl bg-card border border-border hover:border-emerald-500/50 hover:shadow-md transition-all group flex flex-col items-center text-center gap-3 cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
              <ArrowDownCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Nạp tiền</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">VNPAY &amp; VietQR</p>
            </div>
          </Link>

          <Link
            to="/app/withdraw"
            className="p-5 rounded-2xl bg-card border border-border hover:border-amber-500/50 hover:shadow-md transition-all group flex flex-col items-center text-center gap-3 cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
              <ArrowUpCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Rút tiền</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Về ngân hàng</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMyQrOpen(true)}
            className="p-5 rounded-2xl bg-card border border-border hover:border-sky-500/50 hover:shadow-md transition-all group flex flex-col items-center text-center gap-3 cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-sky-500/10 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Mã QR của tôi</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Nhận chuyển tiền</p>
            </div>
          </button>
        </div>
      </div>

      {/* 4. RECENT TRANSACTIONS & SERVICES ROW */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Danh sách biến động số dư gần đây (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold tracking-tight text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <span>Giao dịch gần đây</span>
            </h2>
            <Button asChild variant="ghost" size="sm" className="text-xs text-primary font-semibold hover:text-primary">
              <Link to="/app/transactions" className="inline-flex items-center gap-1">
                <span>Xem tất cả</span>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <Card className="shadow-sm border-border bg-card divide-y divide-border/60 overflow-hidden">
            {isLedgerLoading ? (
              <div className="p-8 space-y-4">
                <div className="h-12 bg-muted rounded-xl animate-pulse" />
                <div className="h-12 bg-muted rounded-xl animate-pulse" />
                <div className="h-12 bg-muted rounded-xl animate-pulse" />
              </div>
            ) : isLedgerError ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-rose-500">Không thể tải danh sách giao dịch gần đây</p>
                <Button size="sm" variant="outline" onClick={() => refetchLedger()}>
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Thử lại
                </Button>
              </div>
            ) : recentTransactions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Chưa có giao dịch nào"
                  description="Các biến động số dư chuyển tiền, nạp rút sẽ hiển thị tại đây."
                />
              </div>
            ) : (
              recentTransactions.map((tx) => {
                const isIncome = tx.direction === 'CREDIT' || tx.direction === 'IN'
                const displayTitle =
                  tx.transferType === 'TOPUP'
                    ? 'Nạp tiền vào ví'
                    : tx.transferType === 'P2P_TRANSFER'
                    ? isIncome
                      ? tx.counterpartyName
                        ? `Nhận tiền từ ${tx.counterpartyName}`
                        : 'Nhận tiền chuyển khoản'
                      : tx.counterpartyName
                      ? `Chuyển tiền tới ${tx.counterpartyName}`
                      : 'Chuyển tiền P2P'
                    : tx.transferType === 'REFUND'
                    ? 'Hoàn tiền giao dịch'
                    : tx.description || 'Giao dịch ví FinVault'

                return (
                  <div
                    key={tx.id}
                    className="p-4 sm:p-4.5 flex items-center justify-between gap-4 hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isIncome ? 'bg-emerald-500/10 text-emerald-600' : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {isIncome ? <ArrowDownCircle className="h-5 w-5" /> : <Send className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{displayTitle}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {tx.createdAt ? formatDateTime(tx.createdAt) : 'Vừa xong'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold tracking-tight ${
                          isIncome ? 'text-emerald-600' : 'text-foreground'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatVnd(tx.amount)}
                      </p>
                      <div className="flex items-center justify-end gap-1 text-[11px] text-emerald-600 font-medium mt-0.5">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Thành công</span>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </Card>
        </div>

        {/* Dịch vụ tiện ích & Bảo mật (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Tiện ích nổi bật */}
          <div className="space-y-3">
            <h2 className="text-base font-bold tracking-tight text-foreground flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" />
              <span>Dịch vụ &amp; Tiện ích</span>
            </h2>

            <Card className="shadow-sm border-border bg-card p-4 space-y-3">
              <Link
                to="/app/utilities"
                className="p-2.5 rounded-xl hover:bg-muted/60 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Nạp tiền điện thoại</p>
                    <p className="text-[11px] text-muted-foreground">Chiết khấu đến 3%</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
              </Link>

              <Link
                to="/app/utilities"
                className="p-2.5 rounded-xl hover:bg-muted/60 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                    <Receipt className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Hóa đơn Điện &amp; Nước</p>
                    <p className="text-[11px] text-muted-foreground">Tự động nhắc kỳ cước</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
              </Link>
            </Card>
          </div>

          {/* Widget Cam kết Bảo mật */}
          <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-primary">
              <ShieldCheck className="h-4 w-4" />
              <span>Bảo vệ kép FinVault</span>
            </div>
            <p className="text-muted-foreground leading-relaxed text-[11px]">
              Mọi giao dịch chuyển tiền đều được bảo vệ bởi mã PIN 6 số và khóa Idempotency chống lặp lệnh giao dịch.
            </p>
          </div>
        </div>
      </div>

      <Dialog open={myQrOpen} onOpenChange={setMyQrOpen}>
        <DialogContent className="max-w-sm rounded-3xl text-center">
          <DialogHeader className="text-center">
            <DialogTitle>Mã QR nhận tiền cá nhân</DialogTitle>
            <DialogDescription className="text-xs">
              Người gửi mở App FinVault quét mã này để chuyển tiền nhanh cho bạn.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="mx-auto inline-flex rounded-2xl border-2 border-primary/20 bg-white p-4 shadow-xs">
              <QRCodeSVG
                value={JSON.stringify({
                  kind: 'P2P_TRANSFER',
                  recipient: user?.phone || user?.email || user?.username || '',
                  fullName: user?.firstName ? `${user.lastName || ''} ${user.firstName}`.trim() : user?.username || ''
                })}
                size={188}
                level="M"
                marginSize={2}
                title="Mã QR nhận tiền cá nhân FinVault"
              />
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
              <p className="font-bold text-foreground">
                {user?.firstName ? `${user.lastName || ''} ${user.firstName}`.trim() : user?.username}
              </p>
              <p className="font-mono text-primary font-semibold">
                STK / SĐT: {user?.phone || user?.email || user?.username}
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}


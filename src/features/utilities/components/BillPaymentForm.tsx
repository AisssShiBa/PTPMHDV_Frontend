import { useState } from 'react'
import {
  BookmarkCheck,
  CheckCircle2,
  Droplets,
  HelpCircle,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  Wifi,
  Zap
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatVnd } from '@/lib/format'
import { BILL_PROVIDERS, billProviderLabel } from '../constants'
import { utilitiesErrorMessage } from '../errors'
import type { SavedBillItem } from '../recentStorage'
import type { BillLookup } from '../types'

interface BillLookupState {
  data?: BillLookup
  isLoading: boolean
  isError: boolean
  error?: unknown
  refetch?: () => void
}

interface BillPaymentFormProps {
  provider: string
  customerCode: string
  onProviderChange: (value: string) => void
  onCustomerCodeChange: (value: string) => void
  onLookup: () => void
  lookup: BillLookupState
  savedBills?: SavedBillItem[]
  onQuickSelectBill?: (provider: string, customerCode: string) => void
  disabled?: boolean
  error?: string | null
}

const SAMPLE_BILL_GUIDE: Record<
  string,
  { title: string; locationHint: string; sampleInvoiceTitle: string; sampleCode: string; note: string }
> = {
  EVN: {
    title: 'Hóa đơn tiền điện (EVN)',
    locationHint: 'Góc trên bên phải giấy báo tiền điện hoặc trong tin nhắn SMS từ EVN, thường bắt đầu bằng EVN... hoặc PE...',
    sampleInvoiceTitle: 'TẬP ĐOÀN ĐIỆN LỰC VIỆT NAM (EVN)',
    sampleCode: 'EVN0001',
    note: 'Mã mẫu sandbox: EVN0001 – EVN0005',
  },
  WATER: {
    title: 'Hóa đơn tiền nước',
    locationHint: 'Mục "Mã danh bộ" hoặc "Mã khách hàng" ở phần thông tin khách hàng trên biên lai thu tiền nước.',
    sampleInvoiceTitle: 'CÔNG TY CẤP NƯỚC ĐÔ THỊ',
    sampleCode: 'WATER0001',
    note: 'Mã mẫu sandbox: WATER0001 – WATER0005',
  },
  INTERNET: {
    title: 'Hóa đơn cước Internet',
    locationHint: 'Mục "Số hợp đồng / Mã khách hàng" trên hóa đơn điện tử hoặc tin nhắn nhắc cước hàng tháng.',
    sampleInvoiceTitle: 'DỊCH VỤ INTERNET BĂNG THÔNG RỘNG',
    sampleCode: 'NET0001',
    note: 'Mã mẫu sandbox: NET0001 – NET0005',
  },
}

const providerIcon = (code: string) => {
  if (code === 'WATER') return <Droplets className="h-5 w-5" />
  if (code === 'INTERNET') return <Wifi className="h-5 w-5" />
  return <Zap className="h-5 w-5" />
}

export function BillPaymentForm({
  provider,
  customerCode,
  onProviderChange,
  onCustomerCodeChange,
  onLookup,
  lookup,
  savedBills = [],
  onQuickSelectBill,
  disabled,
  error
}: BillPaymentFormProps) {
  const [guideOpen, setGuideOpen] = useState(false)
  const guide = SAMPLE_BILL_GUIDE[provider] ?? SAMPLE_BILL_GUIDE.EVN

  return (
    <>
      <Card className="border-border shadow-sm animate-in fade-in-50 duration-200">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
              <span>Tra cứu hóa đơn sinh hoạt</span>
            </CardTitle>
            <Badge
              variant="outline"
              className="border-amber-500/40 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400"
            >
              Mô phỏng
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-foreground">
              Chọn loại hóa đơn cần thanh toán
            </Label>
            <div className="grid grid-cols-3 gap-3">
              {BILL_PROVIDERS.map((item) => {
                const selected = provider === item.code
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => onProviderChange(item.code)}
                    disabled={disabled}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 p-3 transition-all ${
                      selected
                        ? 'border-primary bg-primary/10 shadow-xs'
                        : 'border-border bg-card hover:bg-muted'
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                      {providerIcon(item.code)}
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        selected ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {savedBills.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
                <span>Hóa đơn đã lưu (bấm để tra nhanh kỳ mới)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {savedBills.map((item) => {
                  const active =
                    provider === item.provider &&
                    customerCode.trim().toUpperCase() === item.customerCode
                  return (
                    <button
                      key={`${item.provider}:${item.customerCode}`}
                      type="button"
                      disabled={disabled || lookup.isLoading}
                      onClick={() => {
                        if (onQuickSelectBill) {
                          onQuickSelectBill(item.provider, item.customerCode)
                        } else {
                          onProviderChange(item.provider)
                          onCustomerCodeChange(item.customerCode)
                        }
                      }}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-card text-foreground hover:bg-muted'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <span className="font-mono font-bold">{item.customerCode}</span>
                      <span className="text-[11px] text-muted-foreground">
                        · {billProviderLabel(item.provider)}
                        {item.customerName ? ` (${item.customerName})` : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="utilityCustomerCode" className="text-xs font-semibold text-foreground">
                Mã khách hàng / Mã danh bộ
              </Label>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Xem hướng dẫn lấy mã KH</span>
              </button>
            </div>
            <div className="flex gap-2">
              <Input
                id="utilityCustomerCode"
                value={customerCode}
                onChange={(event) => onCustomerCodeChange(event.target.value.toUpperCase())}
                placeholder={`Ví dụ: ${guide.sampleCode}`}
                disabled={disabled}
                maxLength={64}
                className="h-11 font-mono uppercase"
              />
              <Button
                type="button"
                onClick={onLookup}
                disabled={disabled || lookup.isLoading}
                className="h-11 shrink-0 cursor-pointer gap-1.5 px-4 text-xs font-semibold"
              >
                {lookup.isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Tra cứu</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Mã khách hàng in trên hóa đơn giấy hoặc tin nhắn thông báo cước.</span>
              <button
                type="button"
                disabled={disabled || lookup.isLoading}
                onClick={() => {
                  if (onQuickSelectBill) {
                    onQuickSelectBill(provider, guide.sampleCode)
                  } else {
                    onCustomerCodeChange(guide.sampleCode)
                  }
                }}
                className="cursor-pointer font-semibold text-primary hover:underline disabled:opacity-50"
              >
                Điền mã mẫu ({guide.sampleCode})
              </button>
            </div>
          </div>

          {lookup.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive"
            >
              <span>{utilitiesErrorMessage(lookup.error)}</span>
              {lookup.refetch && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => lookup.refetch?.()}
                  className="h-8 cursor-pointer gap-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </Button>
              )}
            </div>
          )}

          {lookup.data && (
            <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4 animate-in fade-in-50 duration-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/15 pb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  <span className="text-sm font-bold text-foreground">Đã tìm thấy hóa đơn</span>
                </div>
                <Badge className="border-none bg-amber-500/20 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  Chưa thanh toán
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="block text-muted-foreground">Nhà cung cấp:</span>
                  <span className="font-bold text-foreground">{lookup.data.provider}</span>
                </div>
                <div>
                  <span className="block text-muted-foreground">Khách hàng:</span>
                  <span className="font-bold text-foreground">{lookup.data.customerName}</span>
                </div>
                <div>
                  <span className="block text-muted-foreground">Mã khách hàng:</span>
                  <span className="font-mono font-semibold text-foreground">
                    {lookup.data.customerCode}
                  </span>
                </div>
                <div>
                  <span className="block text-muted-foreground">Kỳ hóa đơn:</span>
                  <span className="font-semibold text-foreground">{lookup.data.period}</span>
                </div>
              </div>

              <div className="flex items-baseline justify-between border-t border-primary/15 pt-2">
                <span className="text-xs font-semibold text-muted-foreground">Số tiền cước:</span>
                <span className="text-xl font-bold text-primary">
                  {formatVnd(lookup.data.amount)}
                </span>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-2.5 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-primary" />
              <span>Hướng dẫn xem mã khách hàng</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              {guide.title} — kiểm tra vị trí được khoanh nổi bật trên mẫu hóa đơn dưới đây.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Mẫu hóa đơn minh họa trực quan kiểu ví điện tử */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-dashed border-border pb-2">
                <span className="font-bold text-foreground">{guide.sampleInvoiceTitle}</span>
                <Badge variant="outline" className="text-[10px]">Hóa đơn mẫu</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <p className="text-muted-foreground">Khách hàng</p>
                  <p className="font-semibold text-foreground">NGUYEN VAN AN</p>
                </div>
                <div className="rounded-lg border-2 border-primary bg-primary/10 px-2.5 py-1.5">
                  <p className="text-[10px] font-bold uppercase text-primary">Mã khách hàng</p>
                  <p className="font-mono text-sm font-extrabold text-primary">{guide.sampleCode}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Kỳ thanh toán</p>
                  <p className="font-medium text-foreground">Kỳ hiện tại</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Số tiền</p>
                  <p className="font-semibold text-foreground">350.000 đ</p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-muted-foreground">
              <p>{guide.locationHint}</p>
              <p className="font-medium text-foreground">{guide.note}</p>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                className="flex-1 cursor-pointer"
                onClick={() => {
                  setGuideOpen(false)
                  if (onQuickSelectBill) {
                    onQuickSelectBill(provider, guide.sampleCode)
                  } else {
                    onCustomerCodeChange(guide.sampleCode)
                  }
                }}
              >
                Dùng mã mẫu {guide.sampleCode}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                onClick={() => setGuideOpen(false)}
              >
                Đóng
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

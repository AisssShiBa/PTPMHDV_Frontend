import { CheckCircle2, Clock3, CircleAlert, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { formatDateTime } from '@/lib/format'
import type { MerchantRecord } from '../types/merchant.types'

const status = {
  PENDING: {
    label: 'Đang chờ duyệt',
    description: 'Đăng ký đã được tiếp nhận. Vui lòng chờ kết quả xét duyệt.',
    icon: Clock3,
    style: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  APPROVED: {
    label: 'Đã được phê duyệt',
    description: 'Đối tác của bạn đã được phê duyệt và đang hoạt động.',
    icon: CheckCircle2,
    style: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  REJECTED: {
    label: 'Đăng ký bị từ chối',
    description:
      'Đăng ký chưa được chấp thuận. Vui lòng liên hệ bộ phận hỗ trợ để được hướng dẫn.',
    icon: CircleAlert,
    style: 'text-destructive',
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/30',
  },
}

export function MerchantStatusCard({
  merchant,
  onReload,
}: {
  merchant: MerchantRecord
  onReload: () => void
}) {
  const info = status[merchant.status] ?? {
    label: 'Chưa rõ trạng thái',
    description: 'Vui lòng thử tải lại thông tin.',
    icon: CircleAlert,
    style: 'text-muted-foreground',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  }
  const Icon = info.icon
  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border/60 pb-4">
        <div className="space-y-1">
          <CardTitle className={'flex items-center gap-2 ' + info.style}>
            <Icon className="size-5 shrink-0" />
            <span role="status">{info.label}</span>
          </CardTitle>
          <CardDescription>{info.description}</CardDescription>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className={info.badgeClass}>
            {merchant.status}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={onReload}
            className="cursor-pointer gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tải lại trạng thái</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['Tên thương hiệu', merchant.businessName],
              ['Mã số thuế', merchant.taxId],
              [
                'Số tài khoản thanh toán',
                merchant.bankAccount
                  ? '••••' + merchant.bankAccount.slice(-4)
                  : null,
              ],
              ['Ngày đăng ký', formatDateTime(merchant.createdAt)],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className="space-y-1 rounded-xl border border-border/60 bg-muted/20 p-3.5"
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words text-sm font-semibold text-foreground">
                {value || 'Chưa cung cấp'}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}

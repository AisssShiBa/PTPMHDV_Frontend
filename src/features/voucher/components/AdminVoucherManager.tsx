import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search, Ticket, PauseCircle, PlayCircle } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/apiResponse'
import { formatDateTime, formatVnd } from '@/lib/format'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { EmptyState } from '@/components/common/EmptyState'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import {
  useAdminVouchers,
  useCreateAdminVoucher,
  useUpdateAdminVoucherStatus
} from '../api/voucher.queries'
import {
  createAdminVoucherSchema,
  type CreateAdminVoucherFormValues
} from '../schemas/voucher.schema'
import {
  formatApplicableTypes,
  formatVoucherDiscount,
  getPaymentTypeLabel,
  getVoucherStatusLabel
} from '../utils/voucherFormat'
import {
  VOUCHER_PAYMENT_TYPES,
  type AdminVoucher,
  type VoucherPaymentType,
  type VoucherStatus
} from '../types/voucher.types'

type StatusFilterValue = 'ALL' | VoucherStatus

function defaultDatetimeLocal(offsetHours: number): string {
  const date = new Date(Date.now() + offsetHours * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function AdminTableSkeleton() {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  )
}

export function AdminVoucherManager() {
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('ALL')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [toggleTarget, setToggleTarget] = useState<AdminVoucher | null>(null)

  const vouchersQuery = useAdminVouchers({
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    search: search.trim() || undefined
  })
  const createMutation = useCreateAdminVoucher()
  const updateStatusMutation = useUpdateAdminVoucherStatus()

  const form = useForm<CreateAdminVoucherFormValues>({
    resolver: zodResolver(createAdminVoucherSchema),
    defaultValues: {
      code: '',
      title: '',
      discountType: 'FIXED',
      discountValue: '',
      maxDiscountAmount: '',
      minOrderAmount: '0',
      applicableTypes: [],
      totalQuota: '100',
      perUserLimit: '1',
      startAt: defaultDatetimeLocal(0),
      endAt: defaultDatetimeLocal(24 * 30)
    }
  })

  const discountType = useWatch({ control: form.control, name: 'discountType' })
  const selectedTypes = useWatch({ control: form.control, name: 'applicableTypes' }) ?? []

  const toggleApplicableType = (type: VoucherPaymentType) => {
    const next = selectedTypes.includes(type)
      ? selectedTypes.filter((item) => item !== type)
      : [...selectedTypes, type]
    form.setValue('applicableTypes', next, { shouldValidate: true })
  }

  const handleCreateSubmit = form.handleSubmit(async (values) => {
    try {
      await createMutation.mutateAsync({
        code: values.code.trim().toUpperCase(),
        title: values.title.trim(),
        discountType: values.discountType,
        discountValue: values.discountValue.trim(),
        maxDiscountAmount: values.maxDiscountAmount?.trim() ? values.maxDiscountAmount.trim() : null,
        minOrderAmount: values.minOrderAmount?.trim() ? values.minOrderAmount.trim() : '0',
        applicableTypes: values.applicableTypes ?? [],
        totalQuota: Number.parseInt(values.totalQuota, 10),
        perUserLimit: Number.parseInt(values.perUserLimit, 10),
        startAt: new Date(values.startAt).toISOString(),
        endAt: new Date(values.endAt).toISOString()
      })
      toast.success(`Đã tạo voucher ${values.code.trim().toUpperCase()} thành công.`)
      form.reset({
        code: '',
        title: '',
        discountType: 'FIXED',
        discountValue: '',
        maxDiscountAmount: '',
        minOrderAmount: '0',
        applicableTypes: [],
        totalQuota: '100',
        perUserLimit: '1',
        startAt: defaultDatetimeLocal(0),
        endAt: defaultDatetimeLocal(24 * 30)
      })
      setCreateOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  })

  const handleConfirmToggleStatus = async () => {
    if (!toggleTarget) return
    const nextStatus: VoucherStatus = toggleTarget.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    try {
      await updateStatusMutation.mutateAsync({ id: toggleTarget.id, status: nextStatus })
      toast.success(
        nextStatus === 'PAUSED'
          ? `Đã tạm dừng voucher ${toggleTarget.code}.`
          : `Đã kích hoạt lại voucher ${toggleTarget.code}.`
      )
      setToggleTarget(null)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý Voucher"
        description="Tạo chiến dịch khuyến mãi, theo dõi lượt sử dụng và tạm dừng/kích hoạt mã giảm giá."
        action={
          <Button type="button" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>Tạo voucher mới</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái chiến dịch">
          {(
            [
              { value: 'ALL', label: 'Tất cả' },
              { value: 'ACTIVE', label: 'Đang hoạt động' },
              { value: 'PAUSED', label: 'Đang tạm dừng' }
            ] as const
          ).map((item) => (
            <Button
              key={item.value}
              type="button"
              size="sm"
              variant={statusFilter === item.value ? 'default' : 'outline'}
              onClick={() => setStatusFilter(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã hoặc tiêu đề..."
            className="pl-9 h-9"
            aria-label="Tìm kiếm voucher"
          />
        </div>
      </div>

      {/* Campaign Table */}
      <QueryBoundary
        query={vouchersQuery}
        skeleton={<AdminTableSkeleton />}
        emptyFallback={
          <EmptyState
            icon={<Ticket className="h-6 w-6" />}
            title="Chưa có chiến dịch voucher nào"
            description="Tạo chiến dịch voucher mới để người dùng có thể lưu và áp dụng khi thanh toán."
            action={
              <Button type="button" onClick={() => setCreateOpen(true)} className="gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Tạo voucher mới</span>
              </Button>
            }
          />
        }
      >
        {(vouchers: AdminVoucher[]) => (
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã &amp; Tiêu đề</TableHead>
                  <TableHead>Mức giảm</TableHead>
                  <TableHead>Dịch vụ áp dụng</TableHead>
                  <TableHead>Thống kê lượt dùng</TableHead>
                  <TableHead>Thời hạn (UTC+7)</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vouchers.map((voucher) => {
                  const claimedCount = voucher.stats?.claimedCount ?? voucher.claimedCount ?? 0
                  const reservedCount = voucher.stats?.reservedCount ?? voucher.reservedCount ?? 0
                  const isActive = voucher.status === 'ACTIVE'

                  return (
                    <TableRow key={voucher.id}>
                      <TableCell>
                        <div className="space-y-1">
                          <Badge variant="outline" className="font-mono text-xs font-bold">
                            {voucher.code}
                          </Badge>
                          <p className="text-sm font-medium text-foreground max-w-[240px]">
                            {voucher.title}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs space-y-1">
                        <p className="font-semibold text-primary">{formatVoucherDiscount(voucher)}</p>
                        <p className="text-muted-foreground">
                          Đơn tối thiểu: {formatVnd(voucher.minOrderAmount)}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[200px]">
                        {formatApplicableTypes(voucher.applicableTypes)}
                      </TableCell>
                      <TableCell className="text-xs space-y-0.5">
                        <p className="font-semibold text-foreground">
                          Đã dùng: {voucher.usedCount}/{voucher.totalQuota}
                        </p>
                        <p className="text-muted-foreground">
                          Đã lưu: {claimedCount} • Đang giữ: {reservedCount}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        <p>Từ: {formatDateTime(voucher.startAt)}</p>
                        <p>Đến: {formatDateTime(voucher.endAt)}</p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                          }
                        >
                          {getVoucherStatusLabel(voucher.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={isActive ? 'outline' : 'default'}
                          disabled={updateStatusMutation.isPending}
                          onClick={() => setToggleTarget(voucher)}
                          className="gap-1.5"
                        >
                          {isActive ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5" />
                              <span>Tạm dừng</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Kích hoạt lại</span>
                            </>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </QueryBoundary>

      {/* Create Voucher Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tạo chiến dịch Voucher mới</DialogTitle>
            <DialogDescription>
              Điền thông tin mã giảm giá. Voucher không áp dụng cho giao dịch chuyển tiền P2P.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="voucher-code">Mã voucher</Label>
                <Input
                  id="voucher-code"
                  placeholder="VD: TET2027"
                  {...form.register('code')}
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-destructive">{form.formState.errors.code.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voucher-discount-type">Loại giảm giá</Label>
                <select
                  id="voucher-discount-type"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  {...form.register('discountType')}
                >
                  <option value="FIXED">Giảm cố định (VND)</option>
                  <option value="PERCENT">Giảm theo phần trăm (%)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="voucher-title">Tiêu đề chiến dịch</Label>
              <Input
                id="voucher-title"
                placeholder="VD: Giảm 20.000đ thanh toán QR cửa hàng"
                {...form.register('title')}
              />
              {form.formState.errors.title && (
                <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="voucher-discount-value">
                  {discountType === 'PERCENT' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (VND)'}
                </Label>
                <Input
                  id="voucher-discount-value"
                  placeholder={discountType === 'PERCENT' ? '10' : '15000'}
                  {...form.register('discountValue')}
                />
                {form.formState.errors.discountValue && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.discountValue.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voucher-max-discount">Giảm tối đa (VND)</Label>
                <Input
                  id="voucher-max-discount"
                  placeholder="Để trống nếu không giới hạn"
                  {...form.register('maxDiscountAmount')}
                />
                {form.formState.errors.maxDiscountAmount && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.maxDiscountAmount.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voucher-min-order">Đơn tối thiểu (VND)</Label>
                <Input
                  id="voucher-min-order"
                  placeholder="0"
                  {...form.register('minOrderAmount')}
                />
                {form.formState.errors.minOrderAmount && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.minOrderAmount.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="voucher-total-quota">Tổng lượt phát hành</Label>
                <Input id="voucher-total-quota" type="text" {...form.register('totalQuota')} />
                {form.formState.errors.totalQuota && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.totalQuota.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voucher-per-user-limit">Giới hạn mỗi người dùng</Label>
                <Input id="voucher-per-user-limit" type="text" {...form.register('perUserLimit')} />
                {form.formState.errors.perUserLimit && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.perUserLimit.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="voucher-start-at">Thời gian bắt đầu</Label>
                <Input id="voucher-start-at" type="datetime-local" {...form.register('startAt')} />
                {form.formState.errors.startAt && (
                  <p className="text-xs text-destructive">{form.formState.errors.startAt.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voucher-end-at">Thời gian kết thúc</Label>
                <Input id="voucher-end-at" type="datetime-local" {...form.register('endAt')} />
                {form.formState.errors.endAt && (
                  <p className="text-xs text-destructive">{form.formState.errors.endAt.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Dịch vụ áp dụng (để trống = áp dụng mọi dịch vụ trừ P2P)</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-border p-3">
                {VOUCHER_PAYMENT_TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTypes.includes(type)}
                      onChange={() => toggleApplicableType(type)}
                      className="rounded border-input"
                    />
                    <span>{getPaymentTypeLabel(type)}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Hủy bỏ
              </Button>
              <Button type="submit" loading={createMutation.isPending}>
                Tạo voucher
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Pause / Resume Dialog */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null)
        }}
        title={
          toggleTarget?.status === 'ACTIVE'
            ? `Tạm dừng voucher ${toggleTarget?.code}?`
            : `Kích hoạt lại voucher ${toggleTarget?.code}?`
        }
        description={
          toggleTarget?.status === 'ACTIVE'
            ? 'Người dùng sẽ không thể lưu mới hoặc áp dụng voucher này cho giao dịch mới trong thời gian tạm dừng.'
            : 'Voucher sẽ được mở lại để người dùng lưu và áp dụng trong thời hạn hiệu lực.'
        }
        confirmText={toggleTarget?.status === 'ACTIVE' ? 'Tạm dừng' : 'Kích hoạt lại'}
        variant={toggleTarget?.status === 'ACTIVE' ? 'destructive' : 'default'}
        loading={updateStatusMutation.isPending}
        onConfirm={handleConfirmToggleStatus}
      />
    </div>
  )
}

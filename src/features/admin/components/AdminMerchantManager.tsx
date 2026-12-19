import { useRef, useState } from 'react'
import { CheckCircle2, Search, Store, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { errorMessage } from '@/lib/apiResponse'
import { formatDateTime } from '@/lib/format'
import { useAdminMerchantList, useReviewMerchant } from '../api/admin.queries'
import { merchantReviewSchema } from '../schemas/admin.schema'
import type { AdminMerchantItem, AdminMerchantStatus } from '../types/admin.types'

const PAGE_SIZE = 10

const statusBadge = (status: AdminMerchantStatus) => {
  if (status === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
        <span className="size-1.5 rounded-full bg-amber-500" />
        Chờ duyệt
      </span>
    )
  }
  if (status === 'APPROVED') {
    return (
      <Badge className="border-none bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
        Đã duyệt
      </Badge>
    )
  }
  return (
    <Badge className="border-none bg-destructive/15 text-[10px] font-semibold text-destructive">
      Từ chối
    </Badge>
  )
}

export function AdminMerchantManager() {
  const [status, setStatus] = useState<AdminMerchantStatus | ''>('PENDING')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [action, setAction] = useState<'APPROVED' | 'REJECTED' | null>(null)
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const requestInFlight = useRef(false)

  const list = useAdminMerchantList({ page, limit: PAGE_SIZE, status: status || undefined, search })
  const reviewMerchant = useReviewMerchant()

  const openAction = (item: AdminMerchantItem, nextAction: 'APPROVED' | 'REJECTED') => {
    setSelectedId(item.id)
    setAction(nextAction)
    setReason('')
    setFormError('')
  }

  const handleSubmit = async (e: React.FormEvent, item: AdminMerchantItem) => {
    e.preventDefault()
    if (!action || requestInFlight.current || reviewMerchant.isPending) return

    const parsed = merchantReviewSchema.safeParse({
      status: action,
      detail: reason.trim() || undefined
    })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Dữ liệu xét duyệt chưa hợp lệ.')
      return
    }

    setFormError('')
    requestInFlight.current = true
    try {
      await reviewMerchant.mutateAsync({
        merchantId: item.id,
        status: parsed.data.status,
        detail: parsed.data.detail
      })
      toast.success(
        parsed.data.status === 'APPROVED'
          ? `Đã phê duyệt đối tác ${item.businessName}`
          : `Đã từ chối hồ sơ đối tác ${item.businessName}`
      )
      setAction(null)
      setReason('')
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      requestInFlight.current = false
    }
  }

  const selected = list.data?.content.find((item) => item.id === selectedId) ?? null

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider mb-1">
            <Store className="h-4 w-4" />
            <span>Quản trị đối tác thanh toán</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Duyệt tài khoản Merchant
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Xét duyệt hồ sơ đối tác để kích hoạt ví doanh nghiệp, tạo điểm bán (Outlet) và mã QR thanh toán
          </p>
        </div>
      </div>

      {/* Bộ lọc trạng thái & tìm kiếm */}
      <Card>
        <CardContent className="pt-5 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['PENDING', 'Chờ duyệt'],
                ['APPROVED', 'Đã duyệt'],
                ['REJECTED', 'Từ chối'],
                ['', 'Tất cả']
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value || 'ALL'}
                type="button"
                size="sm"
                variant={status === value ? 'default' : 'outline'}
                onClick={() => {
                  setStatus(value)
                  setPage(1)
                  setSelectedId(null)
                  setAction(null)
                }}
              >
                {label}
              </Button>
            ))}
          </div>

          <form
            className="flex gap-2 w-full sm:w-auto"
            onSubmit={(e) => {
              e.preventDefault()
              setSearch(searchInput.trim())
              setPage(1)
            }}
          >
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên doanh nghiệp..."
              aria-label="Tìm tên doanh nghiệp"
              className="sm:w-64"
            />
            <Button type="submit" variant="outline" size="icon" aria-label="Tìm kiếm">
              <Search className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Danh sách Merchant */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Danh sách hồ sơ đối tác</CardTitle>
            <CardDescription>
              Chọn một hồ sơ để xem chi tiết và phê duyệt hoặc từ chối
            </CardDescription>
          </CardHeader>
          <CardContent>
            <QueryBoundary
              query={list}
              isEmpty={(data) => data.content.length === 0}
              emptyFallback={
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Không có hồ sơ đối tác nào phù hợp bộ lọc hiện tại.
                </p>
              }
            >
              {(data) => (
                <div className="space-y-3">
                  {data.content.map((item) => {
                    const isSelected = item.id === selectedId
                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-4 transition-colors ${
                          isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm text-foreground">
                                {item.businessName}
                              </span>
                              {statusBadge(item.status)}
                            </div>
                            <p className="text-xs text-muted-foreground font-mono truncate">
                              ID: {item.id}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              MST: {item.taxId || 'Chưa cung cấp'} • STK: {item.bankAccount || 'Chưa cung cấp'}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Đăng ký: {formatDateTime(item.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? 'default' : 'outline'}
                              onClick={() => {
                                setSelectedId(item.id)
                                setAction(null)
                                setFormError('')
                              }}
                            >
                              Chi tiết
                            </Button>
                          </div>
                        </div>
                      </div>
                    )
                  })}

                  {data.totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                      <span>
                        Trang {data.page} / {data.totalPages} ({data.totalElements} đối tác)
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          Trước
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={page >= data.totalPages}
                          onClick={() => setPage((p) => p + 1)}
                        >
                          Sau
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </QueryBoundary>
          </CardContent>
        </Card>

        {/* Chi tiết & xét duyệt */}
        <Card className="lg:col-span-2 h-fit">
          <CardHeader>
            <CardTitle className="text-base">Chi tiết & Xét duyệt</CardTitle>
            <CardDescription>
              Duyệt để tạo ví đối tác và cho phép tạo điểm bán / mã QR
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chọn một đối tác ở danh sách bên trái để thao tác.
              </p>
            ) : (
              <div className="space-y-4">
                <dl className="divide-y divide-border/70 text-sm">
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-muted-foreground">Tên doanh nghiệp</dt>
                    <dd className="font-semibold text-right">{selected.businessName}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-muted-foreground">Trạng thái</dt>
                    <dd>{statusBadge(selected.status)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-muted-foreground">Mã số thuế</dt>
                    <dd className="font-mono">{selected.taxId || '—'}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-muted-foreground">Tài khoản nhận</dt>
                    <dd className="font-mono">{selected.bankAccount || '—'}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-muted-foreground">Chủ sở hữu</dt>
                    <dd className="font-mono text-xs break-all text-right">{selected.ownerId}</dd>
                  </div>
                </dl>

                {selected.status === 'PENDING' && (
                  <div className="flex gap-2 pt-2">
                    <Button
                      type="button"
                      className="flex-1 gap-1.5"
                      disabled={reviewMerchant.isPending}
                      onClick={() => openAction(selected, 'APPROVED')}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Phê duyệt
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      className="flex-1 gap-1.5"
                      disabled={reviewMerchant.isPending}
                      onClick={() => openAction(selected, 'REJECTED')}
                    >
                      <XCircle className="h-4 w-4" />
                      Từ chối
                    </Button>
                  </div>
                )}

                {action && (
                  <form
                    onSubmit={(e) => void handleSubmit(e, selected)}
                    className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
                  >
                    <p className="text-sm font-semibold">
                      {action === 'APPROVED' ? 'Xác nhận phê duyệt đối tác' : 'Xác nhận từ chối đối tác'}
                    </p>
                    <div className="space-y-1.5">
                      <Label htmlFor="merchant-review-reason">
                        {action === 'APPROVED' ? 'Ghi chú (không bắt buộc)' : 'Lý do từ chối (bắt buộc)'}
                      </Label>
                      <Input
                        id="merchant-review-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={
                          action === 'APPROVED'
                            ? 'Ví dụ: Hồ sơ doanh nghiệp hợp lệ'
                            : 'Ví dụ: Thiếu thông tin mã số thuế hoặc tài khoản'
                        }
                      />
                    </div>
                    {formError && (
                      <p role="alert" className="text-xs text-destructive font-medium">
                        {formError}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={reviewMerchant.isPending}>
                        {reviewMerchant.isPending ? 'Đang xử lý...' : 'Xác nhận'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={reviewMerchant.isPending}
                        onClick={() => {
                          setAction(null)
                          setFormError('')
                        }}
                      >
                        Hủy
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default AdminMerchantManager


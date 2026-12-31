import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, QrCode, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { merchantQueries } from '../api/merchant.queries'
import { OutletCreateForm } from './OutletCreateForm'
import { OutletQrCard } from './OutletQrCard'
import type { Outlet } from '../types/outlet.types'

export function OutletList({
  owner,
  merchantId,
  businessName,
}: {
  owner: string
  merchantId: string
  businessName: string
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Outlet>()
  const [showCreateForm, setShowCreateForm] = useState(false)
  const query = useQuery(merchantQueries.outlets(owner, merchantId, page))

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Điểm bán và mã QR</h2>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={showCreateForm ? 'outline' : 'default'}
            onClick={() => setShowCreateForm((open) => !open)}
          >
            {showCreateForm ? (
              <>
                <X className="h-4 w-4" />
                <span>Đóng</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>Thêm điểm bán</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void query.refetch()
            }}
            disabled={query.isFetching}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Tải lại</span>
          </Button>
        </div>
      </div>

      {showCreateForm && (
        <div className="rounded-xl border border-border/80 bg-muted/20 p-4">
          <OutletCreateForm owner={owner} merchantId={merchantId} />
        </div>
      )}

      <QueryBoundary
        query={query}
        isEmpty={(data) => data.content.length === 0}
        emptyFallback={
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Chưa có điểm bán nào. Bấm <strong>Thêm điểm bán</strong> để tạo điểm bán đầu tiên.
          </p>
        }
      >
        {(data) => (
          <>
            <ul className="space-y-3">
              {data.content.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-background p-3.5"
                >
                  <div className="min-w-0 break-all space-y-1">
                    <p className="font-semibold text-foreground">{row.name}</p>
                    <p className="inline-block rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {row.code}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected(row)}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Xem QR</span>
                  </Button>
                </li>
              ))}
            </ul>
            {data.totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Trang trước
                </Button>
                <span className="text-xs text-muted-foreground">
                  Trang {data.page}/{data.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </Button>
              </div>
            )}
          </>
        )}
      </QueryBoundary>
      {selected && (
        <OutletQrCard
          merchantId={merchantId}
          businessName={businessName}
          outlet={selected}
          close={() => setSelected(undefined)}
        />
      )}
    </section>
  )
}

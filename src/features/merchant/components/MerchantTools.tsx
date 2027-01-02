import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, QrCode, Smartphone, Store } from 'lucide-react'
import { merchantQueries } from '../api/merchant.queries'
import { OutletList } from './OutletList'
import { MerchantWalletCard } from './MerchantWalletCard'
import { MerchantSettlementPanel } from './MerchantSettlementPanel'
import type { MerchantRecord } from '../types/merchant.types'

export function MerchantTools({
  owner,
  merchant,
}: {
  owner: string
  merchant: MerchantRecord
}) {
  const approved = merchant.status === 'APPROVED'
  const outletsQuery = useQuery({
    ...merchantQueries.outlets(owner, merchant.id, 1),
    enabled: approved,
  })
  const outletCount = outletsQuery.data?.totalElements ?? 0

  if (!approved) {
    return null
  }

  return (
    <div className="space-y-6">
      <MerchantWalletCard
        owner={owner}
        merchantId={merchant.id}
        businessName={merchant.businessName}
      />

      <MerchantSettlementPanel
        owner={owner}
        merchantId={merchant.id}
        defaultBankAccount={merchant.bankAccount}
      />

      <section
        aria-label="Tổng quan vận hành đối tác"
        className="grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Điểm bán hoạt động</p>
            <p className="text-xl font-bold text-foreground">
              {outletsQuery.isPending ? '—' : outletCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Thanh toán QR tại quầy</p>
            <p className="text-sm font-semibold text-foreground inline-flex items-center gap-1 mt-0.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>Sẵn sàng thu tiền</span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Kênh khách thanh toán</p>
            <p className="text-sm font-semibold text-foreground mt-0.5">
              Quét mã trên App FinVault
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8">
          <OutletList
            owner={owner}
            merchantId={merchant.id}
            businessName={merchant.businessName}
          />
        </div>
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-border/70 bg-muted/25 p-5 text-xs text-muted-foreground space-y-2">
            <p className="font-semibold text-sm text-foreground flex items-center gap-2">
              <QrCode className="h-4 w-4 text-primary" />
              <span>Hướng dẫn thu tiền nhanh tại quầy</span>
            </p>
            <p>
              1. Tạo điểm bán (VD: <span className="font-mono">QUAY-01</span>) ở khung bên trái.
            </p>
            <p>
              2. Bấm <strong>Xem QR</strong> để hiển thị mã QR quầy hoặc in ra cho khách hàng mở app FinVault quét và nhập PIN thanh toán trực tiếp vào ví doanh nghiệp.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

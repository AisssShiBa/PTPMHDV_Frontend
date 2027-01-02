import { useState } from 'react'
import { BadgeCheck, QrCode, RefreshCw, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { PasswordSecurityCard, PinSecurityCard, useAuthStore } from '@/features/auth'
import { QueryBoundary } from '@/components/common/QueryBoundary'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/apiResponse'
import { useUserProfile } from '../hooks/useUserProfile'
import { useKycStatus, useRequestTier2Upgrade } from '../api/user.queries'
import type { KycStatus, UserProfile } from '../types/user.types'
import { ProfileForm } from './ProfileForm'
import { KycForm } from './KycForm'

const statusLabels: Record<KycStatus, string> = {
  NONE: 'Chưa nộp hồ sơ',
  PENDING: 'Đang chờ xét duyệt',
  APPROVED: 'Đã được xác thực',
  REJECTED: 'Hồ sơ bị từ chối'
}

export function UserProfilePanel() {
  const authUserId = useAuthStore((state) => state.user?.id)
  return authUserId
    ? <AccountProfile key={authUserId} authUserId={authUserId} />
    : <p role="status" className="p-6 text-sm text-muted-foreground">Vui lòng đăng nhập để xem hồ sơ.</p>
}

function AccountProfile({ authUserId }: { authUserId: string }) {
  const authUser = useAuthStore((state) => state.user)
  const [myQrOpen, setMyQrOpen] = useState(false)
  const profile = useUserProfile(authUserId)
  const kyc = useKycStatus(authUserId)
  const requestTier2 = useRequestTier2Upgrade(authUserId)
  const [tier2Reason, setTier2Reason] = useState('')
  const reload = async () => {
    const [profileResult, kycResult] = await Promise.all([profile.refetch(), kyc.refetch()])
    return profileResult.isSuccess && kycResult.isSuccess
  }
  const savedKyc = (saved: UserProfile) => {
    if (useAuthStore.getState().user?.id !== authUserId) return
    void profile.replace(saved)
    void kyc.submitted(saved)
  }
  return <div className="mx-auto max-w-6xl space-y-6 pb-12">
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <ShieldCheck className="h-4 w-4" /> Bảo mật & định danh
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hồ sơ & Xác minh danh tính (KYC)</h1>
        <p className="mt-1 text-sm text-muted-foreground">Quản lý thông tin cá nhân và theo dõi hồ sơ xác thực.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setMyQrOpen(true)}>
          <QrCode className="h-4 w-4" /> QR của tôi
        </Button>
        <Button variant="outline" onClick={() => { void reload() }} disabled={profile.isFetching || kyc.isFetching}>
          <RefreshCw className="h-4 w-4" /> Làm mới trạng thái
        </Button>
      </div>
    </header>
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
                recipient: profile.data?.phone || authUser?.phone || authUser?.email || authUser?.username || '',
                fullName:
                  profile.data?.fullName ||
                  (authUser?.firstName ? `${authUser.lastName || ''} ${authUser.firstName}`.trim() : authUser?.username || '')
              })}
              size={188}
              level="M"
              marginSize={2}
              title="Mã QR nhận tiền cá nhân FinVault"
            />
          </div>
          <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
            <p className="font-bold text-foreground">
              {profile.data?.fullName ||
                (authUser?.firstName ? `${authUser.lastName || ''} ${authUser.firstName}`.trim() : authUser?.username)}
            </p>
            <p className="font-mono text-primary font-semibold">
              STK / SĐT: {profile.data?.phone || authUser?.phone || authUser?.email || authUser?.username}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <QueryBoundary query={profile} skeleton={<ProfileSkeleton />} isEmpty={(data) => !data}
      emptyFallback={<p role="status">Hồ sơ chưa sẵn sàng. Vui lòng làm mới trạng thái sau.</p>}>
      {(data) => <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Thông tin cá nhân</CardTitle>
              <CardDescription>Email đăng nhập và thông tin liên hệ của bạn.</CardDescription>
            </CardHeader>
            <CardContent><ProfileForm key={data.authUserId} profile={data} onSaved={(saved) => { void profile.replace(saved) }} /></CardContent>
          </Card>
          <PinSecurityCard />
          <PasswordSecurityCard />
        </div>
        <Card className="h-fit lg:col-span-2">
          <CardHeader>
            <CardTitle>Xác minh danh tính</CardTitle>
            <CardDescription>Nộp hai mặt giấy tờ JPEG hoặc PNG, tối đa 5 MiB mỗi ảnh.</CardDescription>
          </CardHeader>
          <CardContent>
            <QueryBoundary query={kyc} skeleton={<ProfileSkeleton />} isEmpty={(status) => !status}
              emptyFallback={<p role="status">Chưa có thông tin trạng thái xác thực. Vui lòng làm mới trạng thái.</p>}>
              {(status) => <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-primary/5 p-4" aria-live="polite">
                  <p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck className="h-5 w-5" />Cấp xác thực: {status.kycTier}</p>
                  <p className="text-sm">{statusLabels[status.kycStatus]}</p>
                </div>
                {status.kycStatus === 'APPROVED' && status.kycTier === 1 && (
                  status.tier2RequestStatus === 'PENDING' ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                      <p className="font-semibold">Đã gửi yêu cầu nâng cấp lên Cấp 2 — Đang chờ Quản trị viên xét duyệt.</p>
                      {status.tier2RequestReason ? (
                        <p>Ghi chú của bạn: {status.tier2RequestReason}</p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                      <div className="space-y-1 text-xs text-amber-900">
                        <p className="font-semibold">Nâng cấp lên Cấp 2 (Hạn mức cao nhất)</p>
                        <p>Tài khoản của bạn đã xác thực <strong>Cấp 1</strong>. Bạn có thể gửi yêu cầu để Quản trị viên xét duyệt nâng lên <strong>Cấp 2</strong>.</p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          value={tier2Reason}
                          maxLength={300}
                          disabled={requestTier2.isPending}
                          placeholder="Ghi chú nhu cầu nâng hạn mức (không bắt buộc)"
                          onChange={(event) => setTier2Reason(event.target.value)}
                          className="bg-background text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={requestTier2.isPending}
                          onClick={() => {
                            requestTier2.mutate(tier2Reason, {
                              onSuccess: () => setTier2Reason('')
                            })
                          }}
                          className="shrink-0"
                        >
                          {requestTier2.isPending ? 'Đang gửi yêu cầu…' : 'Yêu cầu lên Cấp 2'}
                        </Button>
                      </div>
                      {requestTier2.isError && (
                        <p role="alert" className="text-xs text-destructive">{errorMessage(requestTier2.error)}</p>
                      )}
                    </div>
                  )
                )}
                <KycForm key={data.authUserId + ':' + status.kycStatus} profile={{ ...data, ...status }}
                  rejectionReason={status.kycRejectReason} onSaved={savedKyc} onReload={reload} />
                <p className="text-xs text-muted-foreground">Cấp xác thực do hệ thống cung cấp. Ảnh giấy tờ đã gửi chỉ được xem qua liên kết có thời hạn.</p>
              </div>}
            </QueryBoundary>
          </CardContent>
        </Card>
      </div>}
    </QueryBoundary>
  </div>
}

function ProfileSkeleton() {
  return <div role="status" aria-label="Đang tải hồ sơ" className="space-y-4 p-4">
    <div className="h-6 w-40 animate-pulse rounded bg-muted" />
    <div className="h-10 w-full animate-pulse rounded bg-muted" />
    <div className="h-10 w-full animate-pulse rounded bg-muted" />
    <span className="sr-only">Đang tải dữ liệu…</span>
  </div>
}

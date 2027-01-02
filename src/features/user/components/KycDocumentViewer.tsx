import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { resolveImageSource } from '@/lib/ngrokImage'
import { userApi } from '../api/user.api'

export function KycDocumentViewer({ authUserId }: { authUserId: string }) {
  return <AccountDocumentViewer key={authUserId} authUserId={authUserId} />
}

function AccountDocumentViewer({ authUserId }: { authUserId: string }) {
  const [frontSrc, setFrontSrc] = useState<string | null>(null)
  const [backSrc, setBackSrc] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const revokeRef = useRef<Array<() => void>>([])

  const clearImage = () => {
    revokeRef.current.forEach((revoke) => revoke())
    revokeRef.current = []
    setFrontSrc(null)
    setBackSrc(null)
  }

  useEffect(() => () => {
    request.current?.abort()
    clearTimeout(expiry.current)
    revokeRef.current.forEach((revoke) => revoke())
    revokeRef.current = []
  }, [authUserId])

  const open = async () => {
    request.current?.abort()
    clearTimeout(expiry.current)
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setError(''); clearImage()
    try {
      const document = await userApi.getKycDocument(authUserId, controller.signal)
      if (controller.signal.aborted) return
      const rawFront = document.frontUrl || document.url
      const parsedFront = new URL(rawFront)
      if (!['http:', 'https:'].includes(parsedFront.protocol) || !(document.expiresIn > 0)) {
        throw new Error('Invalid document URL')
      }
      const rawBack = document.backUrl || null
      if (rawBack) {
        const parsedBack = new URL(rawBack)
        if (!['http:', 'https:'].includes(parsedBack.protocol)) throw new Error('Invalid back document URL')
      }

      const [resolvedFront, resolvedBack] = await Promise.all([
        resolveImageSource(rawFront, controller.signal),
        rawBack ? resolveImageSource(rawBack, controller.signal) : Promise.resolve(null),
      ])
      if (controller.signal.aborted) {
        resolvedFront.revoke?.()
        resolvedBack?.revoke?.()
        return
      }
      const revokers: Array<() => void> = []
      if (resolvedFront.revoke) revokers.push(resolvedFront.revoke)
      if (resolvedBack?.revoke) revokers.push(resolvedBack.revoke)
      revokeRef.current = revokers

      setFrontSrc(resolvedFront.src)
      setBackSrc(resolvedBack?.src ?? null)
      expiry.current = setTimeout(() => {
        clearImage()
        setError('Liên kết xem ảnh đã hết hạn. Bạn có thể mở lại ảnh.')
      }, document.expiresIn * 1000)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error && !('isAxiosError' in reason)
        ? 'Không thể mở ảnh giấy tờ. Vui lòng thử lại.' : errorMessage(reason))
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }
  return <div className="space-y-3 border-t border-border pt-4">
    <Button type="button" variant="outline" disabled={loading} onClick={() => void open()}>
      {loading ? 'Đang mở ảnh…' : frontSrc ? 'Tải lại ảnh giấy tờ' : 'Xem giấy tờ đã gửi'}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {frontSrc && <div className="space-y-3">
      <div className={backSrc ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'space-y-2'}>
        <div className="space-y-1.5">
          {backSrc && <p className="text-xs font-medium text-muted-foreground">Mặt trước</p>}
          <img src={frontSrc} alt="Giấy tờ xác thực đã gửi (mặt trước)" referrerPolicy="no-referrer"
            className="max-h-80 w-full rounded-lg border border-border object-contain"
            onError={() => { clearImage(); setError('Không tải được ảnh. Vui lòng mở lại ảnh giấy tờ.') }} />
        </div>
        {backSrc && <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Mặt sau</p>
          <img src={backSrc} alt="Giấy tờ xác thực đã gửi (mặt sau)" referrerPolicy="no-referrer"
            className="max-h-80 w-full rounded-lg border border-border object-contain"
            onError={() => { clearImage(); setError('Không tải được ảnh. Vui lòng mở lại ảnh giấy tờ.') }} />
        </div>}
      </div>
      <Button type="button" variant="ghost" onClick={() => { clearImage(); clearTimeout(expiry.current) }}>Đóng ảnh</Button>
    </div>}
  </div>
}

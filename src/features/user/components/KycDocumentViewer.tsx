import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { resolveImageSource } from '@/lib/ngrokImage'
import { userApi } from '../api/user.api'

export function KycDocumentViewer({ authUserId }: { authUserId: string }) {
  return <AccountDocumentViewer key={authUserId} authUserId={authUserId} />
}

interface LoadedImages {
  frontSrc: string
  backSrc?: string
}

function AccountDocumentViewer({ authUserId }: { authUserId: string }) {
  const [images, setImages] = useState<LoadedImages | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const revokersRef = useRef<Array<() => void>>([])

  const clearImages = () => {
    for (const revoke of revokersRef.current) revoke()
    revokersRef.current = []
    setImages(null)
  }

  useEffect(() => () => {
    request.current?.abort()
    clearTimeout(expiry.current)
    for (const revoke of revokersRef.current) revoke()
    revokersRef.current = []
  }, [authUserId])

  const open = async () => {
    request.current?.abort()
    clearTimeout(expiry.current)
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setError(''); clearImages()
    try {
      const document = await userApi.getKycDocument(authUserId, controller.signal)
      if (controller.signal.aborted) return
      const frontRaw = document.frontUrl || document.url
      const parsedFront = new URL(frontRaw)
      if (!['http:', 'https:'].includes(parsedFront.protocol) || !(document.expiresIn > 0)) {
        throw new Error('Invalid document URL')
      }
      if (document.backUrl) {
        const parsedBack = new URL(document.backUrl)
        if (!['http:', 'https:'].includes(parsedBack.protocol)) throw new Error('Invalid back document URL')
      }
      const [resolvedFront, resolvedBack] = await Promise.all([
        resolveImageSource(frontRaw, controller.signal),
        document.backUrl ? resolveImageSource(document.backUrl, controller.signal) : Promise.resolve(undefined),
      ])
      if (controller.signal.aborted) {
        resolvedFront.revoke?.()
        resolvedBack?.revoke?.()
        return
      }
      revokersRef.current = [resolvedFront.revoke, resolvedBack?.revoke].filter(
        (fn): fn is () => void => Boolean(fn)
      )
      setImages({ frontSrc: resolvedFront.src, backSrc: resolvedBack?.src })
      expiry.current = setTimeout(() => {
        clearImages()
        setError('Liên kết xem ảnh đã hết hạn. Bạn có thể mở lại ảnh.')
      }, document.expiresIn * 1000)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error && !('isAxiosError' in reason)
        ? 'Không thể mở ảnh giấy tờ. Vui lòng thử lại.' : errorMessage(reason))
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }

  return <div className="space-y-3 border-t border-border pt-4">
    <Button type="button" variant="outline" disabled={loading} onClick={() => void open()}>
      {loading ? 'Đang mở ảnh…' : images ? 'Tải lại ảnh giấy tờ' : 'Xem giấy tờ đã gửi'}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {images && <div className="space-y-2">
      <div className={images.backSrc ? 'grid gap-3 sm:grid-cols-2' : ''}>
        <figure className="space-y-1">
          {images.backSrc && <figcaption className="text-xs font-medium text-muted-foreground">Mặt trước</figcaption>}
          <img src={images.frontSrc} alt="Giấy tờ xác thực đã gửi" referrerPolicy="no-referrer"
            className="max-h-80 w-full rounded-lg border border-border object-contain"
            onError={() => { clearImages(); setError('Không tải được ảnh. Vui lòng mở lại ảnh giấy tờ.') }} />
        </figure>
        {images.backSrc && (
          <figure className="space-y-1">
            <figcaption className="text-xs font-medium text-muted-foreground">Mặt sau</figcaption>
            <img src={images.backSrc} alt="Giấy tờ xác thực mặt sau đã gửi" referrerPolicy="no-referrer"
              className="max-h-80 w-full rounded-lg border border-border object-contain"
              onError={() => { clearImages(); setError('Không tải được ảnh. Vui lòng mở lại ảnh giấy tờ.') }} />
          </figure>
        )}
      </div>
      <Button type="button" variant="ghost" onClick={() => { clearImages(); clearTimeout(expiry.current) }}>Đóng ảnh</Button>
    </div>}
  </div>
}

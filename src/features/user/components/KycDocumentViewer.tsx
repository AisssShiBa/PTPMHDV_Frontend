import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/apiResponse'
import { resolveImageSource } from '@/lib/ngrokImage'
import { userApi } from '../api/user.api'

export function KycDocumentViewer({ authUserId }: { authUserId: string }) {
  return <AccountDocumentViewer key={authUserId} authUserId={authUserId} />
}

function AccountDocumentViewer({ authUserId }: { authUserId: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const revokeRef = useRef<(() => void) | undefined>(undefined)

  const clearImage = () => {
    revokeRef.current?.()
    revokeRef.current = undefined
    setUrl(null)
  }

  useEffect(() => () => {
    request.current?.abort()
    clearTimeout(expiry.current)
    revokeRef.current?.()
    revokeRef.current = undefined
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
      const parsed = new URL(document.url)
      if (!['http:', 'https:'].includes(parsed.protocol) || !(document.expiresIn > 0)) throw new Error('Invalid document URL')
      const resolved = await resolveImageSource(document.url, controller.signal)
      if (controller.signal.aborted) {
        resolved.revoke?.()
        return
      }
      revokeRef.current = resolved.revoke
      setUrl(resolved.src)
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
      {loading ? 'Đang mở ảnh…' : url ? 'Tải lại ảnh giấy tờ' : 'Xem giấy tờ đã gửi'}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {url && <div className="space-y-2">
      <img src={url} alt="Giấy tờ xác thực đã gửi" referrerPolicy="no-referrer"
        className="max-h-80 w-full rounded-lg border border-border object-contain"
        onError={() => { clearImage(); setError('Không tải được ảnh. Vui lòng mở lại ảnh giấy tờ.') }} />
      <Button type="button" variant="ghost" onClick={() => { clearImage(); clearTimeout(expiry.current) }}>Đóng ảnh</Button>
    </div>}
  </div>
}

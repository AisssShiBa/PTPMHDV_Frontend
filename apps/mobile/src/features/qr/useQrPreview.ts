import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@finvault/api-client'
import { useFeatureScaffold } from '../../lib/featureScaffold'
import { qrPages, qrUi } from './fixtures'
import { parseScannedQrPayload } from './qrParser'
import type {
  CameraPermissionState,
  MerchantQrVerifyResult,
  QrApiPort,
  QrCameraScannerPort,
  QrScannerPhase,
  QrView
} from './types'

export interface UseQrScannerOptions {
  api: Pick<QrApiPort, 'verifyMerchantQr' | 'confirmQrLogin'>
  camera?: QrCameraScannerPort
  onMerchantVerified?: (verified: MerchantQrVerifyResult) => void
  onQrLoginIntent?: (payload: { qrId: string; nonce: string }) => void
}

export type UseQrPreviewOptions = UseQrScannerOptions

/**
 * Preview scaffold hook used by B16 Stitch preview screens when camera/live API is not active.
 */
export function useQrPreview(view: QrView) {
  return { ...useFeatureScaffold(qrPages, view), ui: qrUi }
}

/**
 * Coordinates camera permissions, single-frame single-intent locking,
 * QR login confirmation (without confirming on cancel), and server-side
 * merchant QR verification without embedding any HMAC secret in the app.
 */
export function useQrScanner({
  api,
  camera,
  onMerchantVerified,
  onQrLoginIntent
}: UseQrScannerOptions) {
  const [phase, setPhase] = useState<QrScannerPhase>({
    step: 'PERMISSION_REQUIRED',
    permission: camera ? 'undetermined' : 'unavailable'
  })
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')
  const scanLockedRef = useRef(false)
  const mountedRef = useRef(true)
  const requestAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      requestAbortRef.current?.abort()
    }
  }, [])

  const checkPermission = useCallback(async (): Promise<CameraPermissionState> => {
    if (!camera) {
      if (mountedRef.current) {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: 'unavailable' })
      }
      return 'unavailable'
    }
    try {
      const status = await camera.getPermissionStatus()
      if (!mountedRef.current) return status
      if (status === 'granted') {
        scanLockedRef.current = false
        setPhase({ step: 'SCANNING' })
      } else {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: status })
      }
      return status
    } catch {
      if (mountedRef.current) {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: 'unavailable' })
      }
      return 'unavailable'
    }
  }, [camera])

  useEffect(() => {
    if (!camera) return
    let active = true
    void camera.getPermissionStatus().then(
      (status) => {
        if (!active || !mountedRef.current) return
        if (status === 'granted') {
          scanLockedRef.current = false
          setPhase({ step: 'SCANNING' })
        } else {
          setPhase({ step: 'PERMISSION_REQUIRED', permission: status })
        }
      },
      () => {
        if (!active || !mountedRef.current) return
        setPhase({ step: 'PERMISSION_REQUIRED', permission: 'unavailable' })
      }
    )
    return () => {
      active = false
    }
  }, [camera])

  const requestPermission = useCallback(async (): Promise<CameraPermissionState> => {
    if (!camera) {
      if (mountedRef.current) {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: 'unavailable' })
      }
      return 'unavailable'
    }
    try {
      const status = await camera.requestPermission()
      if (!mountedRef.current) return status
      if (status === 'granted') {
        scanLockedRef.current = false
        setPhase({ step: 'SCANNING' })
      } else {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: status })
      }
      return status
    } catch {
      if (mountedRef.current) {
        setPhase({ step: 'PERMISSION_REQUIRED', permission: 'denied' })
      }
      return 'denied'
    }
  }, [camera])

  const resetScanner = useCallback(() => {
    requestAbortRef.current?.abort()
    requestAbortRef.current = null
    scanLockedRef.current = false
    setLoginBusy(false)
    setLoginError('')
    setPhase((prev) => {
      if (prev.step === 'PERMISSION_REQUIRED' && prev.permission !== 'granted') {
        return prev
      }
      return { step: 'SCANNING' }
    })
  }, [])

  const cancelQrLogin = useCallback(() => {
    // Canceling QR login must never invoke api.confirmQrLogin.
    resetScanner()
  }, [resetScanner])

  const handleRawScan = useCallback(async (rawData: string): Promise<void> => {
    // Enforce single-intent per scan session until explicitly reset.
    if (scanLockedRef.current) return
    scanLockedRef.current = true
    setLoginError('')

    const intent = parseScannedQrPayload(rawData)
    if (intent.kind === 'INVALID') {
      if (mountedRef.current) {
        setPhase({ step: 'ERROR', message: intent.reason })
      }
      return
    }

    if (intent.kind === 'QR_LOGIN') {
      onQrLoginIntent?.({ qrId: intent.qrId, nonce: intent.nonce })
      if (mountedRef.current) {
        setPhase({ step: 'QR_LOGIN_CONFIRM', qrId: intent.qrId, nonce: intent.nonce })
      }
      return
    }

    if (mountedRef.current) {
      setPhase({ step: 'VERIFYING', intent })
    }

    requestAbortRef.current?.abort()
    const controller = new AbortController()
    requestAbortRef.current = controller

    try {
      const verified = await api.verifyMerchantQr(intent.token, controller.signal)
      if (!mountedRef.current || controller.signal.aborted) return
      if (
        verified.merchantId !== intent.shape.merchantId ||
        verified.outletId !== intent.shape.outletId ||
        verified.outletCode !== intent.shape.outletCode ||
        verified.paymentDestination.destinationOwnerType !== 'MERCHANT' ||
        verified.paymentDestination.destinationUserId !== verified.merchantId
      ) {
        setPhase({
          step: 'ERROR',
          message: 'Thông tin điểm bán trả về không khớp với mã QR đã quét.'
        })
        return
      }
      setPhase({ step: 'MERCHANT_READY', verified, qrToken: intent.token })
      onMerchantVerified?.(verified)
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return
      const message = error instanceof ApiError
        ? error.message
        : 'Không thể xác minh mã QR điểm bán. Vui lòng thử lại.'
      setPhase({ step: 'ERROR', message })
    }
  }, [api, onMerchantVerified, onQrLoginIntent])

  const confirmQrLogin = useCallback(async () => {
    if (phase.step !== 'QR_LOGIN_CONFIRM' || requestAbortRef.current) return
    const controller = new AbortController()
    requestAbortRef.current = controller
    setLoginBusy(true)
    setLoginError('')
    const { qrId, nonce } = phase
    try {
      await api.confirmQrLogin({ qrId, nonce }, controller.signal)
      if (!mountedRef.current || controller.signal.aborted) return
      setPhase({ step: 'QR_LOGIN_DONE', message: 'Đã xác nhận đăng nhập trên Web.' })
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return
      const message = error instanceof ApiError
        ? error.message
        : 'Không thể xác nhận đăng nhập QR. Vui lòng thử lại.'
      setLoginError(message)
      setPhase({ step: 'ERROR', message })
    } finally {
      if (requestAbortRef.current === controller) {
        requestAbortRef.current = null
        if (mountedRef.current) setLoginBusy(false)
      }
    }
  }, [api, phase])

  return {
    phase,
    loginBusy,
    loginError,
    isScanLocked: () => scanLockedRef.current,
    checkPermission,
    requestPermission,
    handleRawScan,
    confirmQrLogin,
    cancelQrLogin,
    resetScanner
  }
}

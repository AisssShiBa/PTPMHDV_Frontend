import { useCallback, useEffect, useRef, useState } from 'react'
import { mobileSessionStore } from '../../lib/api'
import { toUnsignedUpperName } from '../../lib/money'
import { useFeatureScaffold, type FeatureScaffoldModel } from '../../lib/featureScaffold'
import { fetchWallet, subscribeWallet } from '../wallet'
import { merchantResults, paymentPages, paymentUi } from './fixtures'
import {
  computeConfirmViewModel,
  computePaymentReceiptViewModel,
  computeQuoteReviewViewModel,
  computeTransferEntryViewModel,
} from './payment.adapter'
import {
  cancelPinRequest,
  checkActivePaymentStatus,
  clearPaymentFlowCache,
  getActiveP2pQuoteHandoff,
  getPaymentFlowSnapshot,
  openPinVerification,
  performP2pQuote,
  performRecipientLookup,
  refreshQuoteIfExpired,
  resetPaymentFlowForNewTransfer,
  setPaymentAvailableBalance,
  submitP2pCheckout,
  submitPaymentConfirmation,
  subscribePaymentFlow,
  updateTransferDraft,
} from './payment.query'
import type {
  ConfirmPaymentViewModel,
  P2pQuoteHandoff,
  PaymentPinHandlers,
  PaymentPinRequest,
  PaymentReceiptViewModel,
  PaymentView,
  QuoteReviewViewModel,
  TransferEntryViewModel,
} from './types'

export interface UsePaymentPreviewOptions {
  mode?: 'auto' | 'preview' | 'live'
  ownerId?: string | null
  senderName?: string
  initialRecipient?: string
  onSubmitQuote?: (handoff: P2pQuoteHandoff) => void
  onRequestPin?: (request: PaymentPinRequest, handlers: PaymentPinHandlers) => void
}

export type LivePaymentStage = 'transfer' | 'quote' | 'confirm' | 'result'

export type PaymentPreviewModel = Omit<FeatureScaffoldModel, 'source'> & {
  source: 'fixture' | 'api'
  isLive: boolean
  liveStage: LivePaymentStage
  ui: typeof paymentUi
  liveTransfer?: TransferEntryViewModel
  liveQuote?: QuoteReviewViewModel
  liveConfirm?: ConfirmPaymentViewModel
  liveReceipt?: PaymentReceiptViewModel
  onRecipientQueryChange?: (value: string) => void
  onLookupPress?: () => Promise<void>
  onAutoLookup?: () => Promise<void>
  onAmountChange?: (value: string) => void
  onNoteChange?: (value: string) => void
  onRequestQuote?: (onSuccessNavigate?: () => void) => Promise<boolean>
  onRefreshQuote?: () => Promise<void>
  onConfirmQuote?: () => Promise<void>
  onOpenPinPrompt?: () => void
  onCheckStatus?: () => Promise<void>
  onStartNewTransfer?: () => boolean
}

export function usePaymentPreview(
  view: PaymentView,
  origin?: 'merchant',
  options?: UsePaymentPreviewOptions
): PaymentPreviewModel {
  const previewModel = useFeatureScaffold(paymentPages, view)
  const sessionOwnerId = mobileSessionStore.getUserId() || null
  const activeOwnerId = options?.ownerId !== undefined ? options.ownerId : sessionOwnerId

  const isLive =
    origin !== 'merchant' &&
    (options?.mode === 'live' ||
      !__DEV__ ||
      (options?.mode !== 'preview' && Boolean(activeOwnerId)))

  const prevOwnerRef = useRef<string | null>(activeOwnerId)
  const submittingQuoteRef = useRef(false)
  const submittingCheckoutRef = useRef(false)
  const holdSyncedForPaymentRef = useRef<string | null>(null)
  const lastAutoLookedUpRef = useRef('')
  const noteEditedRef = useRef(false)
  const [clockNow, setClockNow] = useState<number>(() => Date.now())
  const [, setStoreRevision] = useState(0)

  const defaultNote = (() => {
    const normalized = toUnsignedUpperName(options?.senderName)
    return normalized
      ? `${normalized} DA CHUYEN KHOAN TU VI FINVAULT`
      : 'DA CHUYEN KHOAN TU VI FINVAULT'
  })()

  const syncFromStore = useCallback(() => {
    setClockNow(Date.now())
    setStoreRevision((rev) => rev + 1)
  }, [])

  // Contract C06: Immediately purge RAM flow state when session owner logs out or changes
  useEffect(() => {
    const prevOwner = prevOwnerRef.current
    if (prevOwner && prevOwner !== activeOwnerId) {
      if (!activeOwnerId) {
        clearPaymentFlowCache()
      } else {
        clearPaymentFlowCache(prevOwner)
      }
    }
    prevOwnerRef.current = activeOwnerId
  }, [activeOwnerId])

  // Subscribe to RAM payment flow store across Transfer, Quote, Confirm & Receipt instances (Contract C05)
  useEffect(() => {
    if (!isLive || !activeOwnerId) {
      return
    }

    let mounted = false
    const unsubscribe = subscribePaymentFlow(activeOwnerId, () => {
      if (mounted) syncFromStore()
    })
    mounted = true

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [isLive, activeOwnerId, syncFromStore])

  useEffect(() => {
    if (!isLive || !activeOwnerId || view !== 'transfer') {
      return
    }
    const initialRecipient = options?.initialRecipient?.trim()
    if (!initialRecipient) return
    updateTransferDraft(activeOwnerId, { recipientQuery: initialRecipient })
    void performRecipientLookup(activeOwnerId)
  }, [isLive, activeOwnerId, view, options?.initialRecipient])

  // Load & subscribe to source wallet availableBalance via public ../wallet export (Contract A8: never compute locally)
  useEffect(() => {
    if (!isLive || !activeOwnerId || view !== 'transfer') {
      return
    }

    let cancelled = false
    const unsubscribeWallet = subscribeWallet(activeOwnerId, (walletState) => {
      if (cancelled) return
      if (walletState.data) {
        setPaymentAvailableBalance(activeOwnerId, walletState.data.availableBalance)
      }
    })

    void fetchWallet(activeOwnerId)
      .then((wallet) => {
        if (!cancelled) {
          setPaymentAvailableBalance(activeOwnerId, wallet.availableBalance)
        }
      })
      .catch(() => {
        // Keep last valid server balance if already cached; do not overwrite with fake value
      })

    return () => {
      cancelled = true
      unsubscribeWallet()
    }
  }, [isLive, activeOwnerId, view])

  const snapshot = isLive ? getPaymentFlowSnapshot(activeOwnerId) : getPaymentFlowSnapshot(null)
  const latestReceivedAt = Math.max(
    snapshot.quote?.receivedAt ?? 0,
    snapshot.checkoutAttempt.payment?.receivedAt ?? 0
  )
  const renderNow = Math.max(clockNow, latestReceivedAt)

  const holdDeadline = snapshot.checkoutAttempt.payment?.holdDeadline ?? null
  const hasActiveCountdown =
    isLive &&
    Boolean(activeOwnerId) &&
    ((snapshot.quote !== null && snapshot.quote.deadline > renderNow) ||
      (holdDeadline !== null &&
        holdDeadline > renderNow &&
        (snapshot.execution.phase === 'awaiting-pin' ||
          snapshot.execution.phase === 'pin-required')) ||
      snapshot.lookupCooldownUntil > renderNow ||
      snapshot.quoteCooldownUntil > renderNow)

  // 1-second ticker strictly scoped to active quote/hold/cooldown timers; cleaned up on unmount/owner change
  useEffect(() => {
    if (!hasActiveCountdown) {
      return
    }

    const timer = setInterval(() => {
      const now = Date.now()
      if (activeOwnerId) {
        getActiveP2pQuoteHandoff(activeOwnerId, now)
        const currentSnap = getPaymentFlowSnapshot(activeOwnerId)
        const currentHold = currentSnap.checkoutAttempt.payment
        if (
          currentHold &&
          currentHold.holdDeadline !== null &&
          now >= currentHold.holdDeadline &&
          (currentSnap.execution.phase === 'awaiting-pin' ||
            currentSnap.execution.phase === 'pin-required') &&
          holdSyncedForPaymentRef.current !== currentHold.id
        ) {
          holdSyncedForPaymentRef.current = currentHold.id
          void checkActivePaymentStatus(activeOwnerId).catch(() => {})
        }
      }
      setClockNow(now)
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [hasActiveCountdown, activeOwnerId])

  const onRequestPin = options?.onRequestPin
  const onSubmitQuote = options?.onSubmitQuote

  const invokePinBridge = useCallback(
    (ownerId: string, pinRequest: PaymentPinRequest) => {
      if (!onRequestPin) return
      onRequestPin(pinRequest, {
        submitToken: (oneTimeAuthToken: string) => {
          void submitPaymentConfirmation(ownerId, pinRequest.requestId, oneTimeAuthToken).catch(
            () => {}
          )
        },
        cancel: () => {
          cancelPinRequest(ownerId, pinRequest.requestId)
        },
      })
    },
    [onRequestPin]
  )

  // Prefill default transfer note on live transfer screen when untouched
  useEffect(() => {
    if (!isLive || !activeOwnerId || view !== 'transfer' || noteEditedRef.current) return
    const currentSnap = getPaymentFlowSnapshot(activeOwnerId)
    if (!currentSnap.draft.note.trim()) {
      updateTransferDraft(activeOwnerId, { note: defaultNote })
    }
  }, [isLive, activeOwnerId, view, defaultNote])

  const handleRecipientQueryChange = useCallback(
    (value: string) => {
      if (!activeOwnerId) return
      lastAutoLookedUpRef.current = ''
      updateTransferDraft(activeOwnerId, { recipientQuery: value.replace(/\D/g, '') })
    },
    [activeOwnerId]
  )

  const handleLookupPress = useCallback(async () => {
    if (!activeOwnerId) return
    const currentQuery = getPaymentFlowSnapshot(activeOwnerId).draft.recipientQuery.trim()
    lastAutoLookedUpRef.current = currentQuery
    try {
      await performRecipientLookup(activeOwnerId)
    } catch {
      // Handled via store
    }
  }, [activeOwnerId])

  const handleAutoLookup = useCallback(async () => {
    if (!activeOwnerId) return
    const snap = getPaymentFlowSnapshot(activeOwnerId)
    const trimmed = snap.draft.recipientQuery.trim()
    if (
      !trimmed ||
      snap.recipient ||
      snap.lookupStatus === 'searching' ||
      snap.lookupCooldownUntil > Date.now() ||
      lastAutoLookedUpRef.current === trimmed
    ) {
      return
    }
    lastAutoLookedUpRef.current = trimmed
    try {
      await performRecipientLookup(activeOwnerId)
    } catch {
      // Handled via store
    }
  }, [activeOwnerId])

  const handleAmountChange = useCallback(
    (value: string) => {
      if (!activeOwnerId) return
      updateTransferDraft(activeOwnerId, { amount: value })
    },
    [activeOwnerId]
  )

  const handleNoteChange = useCallback(
    (value: string) => {
      if (!activeOwnerId) return
      noteEditedRef.current = true
      updateTransferDraft(activeOwnerId, { note: value })
    },
    [activeOwnerId]
  )

  const handleRequestQuote = useCallback(
    async (onSuccessNavigate?: () => void): Promise<boolean> => {
      if (!activeOwnerId || submittingQuoteRef.current) {
        return false
      }
      submittingQuoteRef.current = true
      try {
        const quote = await performP2pQuote(activeOwnerId)
        if (quote) {
          onSuccessNavigate?.()
          return true
        }
        return false
      } catch {
        return false
      } finally {
        submittingQuoteRef.current = false
      }
    },
    [activeOwnerId]
  )

  const handleRefreshQuote = useCallback(async () => {
    if (!activeOwnerId || submittingQuoteRef.current) {
      return
    }
    submittingQuoteRef.current = true
    try {
      await refreshQuoteIfExpired(activeOwnerId, { force: true })
    } catch {
      // Handled via store
    } finally {
      submittingQuoteRef.current = false
    }
  }, [activeOwnerId])

  const handleConfirmQuote = useCallback(async () => {
    if (!activeOwnerId || submittingCheckoutRef.current) {
      return
    }
    submittingCheckoutRef.current = true
    try {
      if (onSubmitQuote) {
        const handoff = getActiveP2pQuoteHandoff(activeOwnerId, Date.now())
        if (handoff) {
          onSubmitQuote(handoff)
        }
      }
      const outcome = await submitP2pCheckout(activeOwnerId)
      if (outcome?.pinRequest) {
        invokePinBridge(activeOwnerId, outcome.pinRequest)
      }
    } catch {
      // Handled via store
    } finally {
      submittingCheckoutRef.current = false
    }
  }, [activeOwnerId, onSubmitQuote, invokePinBridge])

  const handleOpenPinPrompt = useCallback(() => {
    if (!activeOwnerId) return
    const pinRequest = openPinVerification(activeOwnerId)
    if (pinRequest) {
      invokePinBridge(activeOwnerId, pinRequest)
    }
  }, [activeOwnerId, invokePinBridge])

  const handleCheckStatus = useCallback(async () => {
    if (!activeOwnerId) return
    try {
      await checkActivePaymentStatus(activeOwnerId)
    } catch {
      // Handled via store
    }
  }, [activeOwnerId])

  const handleStartNewTransfer = useCallback((): boolean => {
    if (!activeOwnerId) return false
    lastAutoLookedUpRef.current = ''
    noteEditedRef.current = false
    const reset = resetPaymentFlowForNewTransfer(activeOwnerId)
    if (reset) {
      updateTransferDraft(activeOwnerId, { note: defaultNote })
    }
    return reset
  }, [activeOwnerId, defaultNote])

  // --- 1. PREVIEW MODE (Unauthenticated or Merchant Preview) ---
  if (!isLive) {
    return {
      ...previewModel,
      isLive: false,
      liveStage: view,
      page:
        view === 'result'
          ? {
              ...previewModel.page,
              rows: origin === 'merchant' ? paymentUi.merchantRows : paymentUi.receiptRows,
            }
          : previewModel.page,
      ui: {
        ...paymentUi,
        results: origin === 'merchant' ? merchantResults : paymentUi.results,
      },
    }
  }

  // --- 2. LIVE API MODE (Authenticated Real Backend) ---
  let liveStage: LivePaymentStage = view
  if (view === 'result') {
    liveStage = 'result'
  } else if (
    snapshot.execution.phase === 'completed' ||
    snapshot.execution.phase === 'unknown'
  ) {
    liveStage = 'result'
  } else if (
    view === 'confirm' ||
    snapshot.checkoutAttempt.phase === 'contract-error' ||
    snapshot.execution.phase === 'awaiting-pin' ||
    snapshot.execution.phase === 'pin-required' ||
    snapshot.execution.phase === 'confirming' ||
    snapshot.execution.phase === 'checking'
  ) {
    liveStage = 'confirm'
  } else if (view === 'quote') {
    liveStage = 'quote'
  } else {
    liveStage = 'transfer'
  }

  const liveTransfer = computeTransferEntryViewModel(snapshot, renderNow)
  const liveQuote = computeQuoteReviewViewModel(snapshot, renderNow, true)
  const liveConfirm = computeConfirmViewModel(
    snapshot,
    renderNow,
    Boolean(onRequestPin)
  )
  const liveReceipt = computePaymentReceiptViewModel(snapshot)

  return {
    ...previewModel,
    source: 'api' as const,
    isLive: true,
    liveStage,
    ui: paymentUi,
    liveTransfer,
    liveQuote,
    liveConfirm,
    liveReceipt,
    onRecipientQueryChange: handleRecipientQueryChange,
    onLookupPress: handleLookupPress,
    onAutoLookup: handleAutoLookup,
    onAmountChange: handleAmountChange,
    onNoteChange: handleNoteChange,
    onRequestQuote: handleRequestQuote,
    onRefreshQuote: handleRefreshQuote,
    onConfirmQuote: handleConfirmQuote,
    onOpenPinPrompt: handleOpenPinPrompt,
    onCheckStatus: handleCheckStatus,
    onStartNewTransfer: handleStartNewTransfer,
  }
}

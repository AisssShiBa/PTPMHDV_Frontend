import { useCallback, useEffect, useRef, useState } from 'react'
import { mobileSessionStore } from '../../lib/api'
import { useFeatureScaffold, type FeatureScaffoldModel } from '../../lib/featureScaffold'
import { fetchWallet } from '../wallet'
import { merchantResults, paymentPages, paymentUi } from './fixtures'
import {
  computeQuoteReviewViewModel,
  computeTransferEntryViewModel,
} from './payment.adapter'
import {
  clearPaymentFlowCache,
  getActiveP2pQuoteHandoff,
  getPaymentFlowSnapshot,
  performP2pQuote,
  performRecipientLookup,
  refreshQuoteIfExpired,
  setPaymentAvailableBalance,
  subscribePaymentFlow,
  updateTransferDraft,
} from './payment.query'
import type {
  P2pQuoteHandoff,
  PaymentView,
  QuoteReviewViewModel,
  TransferEntryViewModel,
} from './types'

export interface UsePaymentPreviewOptions {
  mode?: 'auto' | 'preview' | 'live'
  ownerId?: string | null
  onSubmitQuote?: (handoff: P2pQuoteHandoff) => void
}

export type PaymentPreviewModel = Omit<FeatureScaffoldModel, 'source'> & {
  source: 'fixture' | 'api'
  isLive: boolean
  ui: typeof paymentUi
  liveTransfer?: TransferEntryViewModel
  liveQuote?: QuoteReviewViewModel
  onRecipientQueryChange?: (value: string) => void
  onLookupPress?: () => Promise<void>
  onAmountChange?: (value: string) => void
  onNoteChange?: (value: string) => void
  onRequestQuote?: (onSuccessNavigate?: () => void) => Promise<boolean>
  onRefreshQuote?: () => Promise<void>
  onConfirmQuote?: () => void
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
  const [clockNow, setClockNow] = useState<number>(() => Date.now())
  const [, setStoreRevision] = useState(0)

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

  // Subscribe to RAM payment flow store across Transfer & Quote screen instances (Contract C05)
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

  // Load source wallet availableBalance via public ../wallet export (if readable)
  useEffect(() => {
    if (!isLive || !activeOwnerId || view !== 'transfer') {
      return
    }

    let cancelled = false
    void fetchWallet(activeOwnerId)
      .then((wallet) => {
        if (!cancelled) {
          setPaymentAvailableBalance(activeOwnerId, wallet.availableBalance)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPaymentAvailableBalance(activeOwnerId, null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [isLive, activeOwnerId, view])

  const snapshot = isLive ? getPaymentFlowSnapshot(activeOwnerId) : getPaymentFlowSnapshot(null)
  const renderNow = snapshot.quote
    ? Math.max(clockNow, snapshot.quote.receivedAt)
    : clockNow
  const hasActiveCountdown =
    isLive &&
    Boolean(activeOwnerId) &&
    ((snapshot.quote !== null && snapshot.quote.deadline > renderNow) ||
      snapshot.lookupCooldownUntil > renderNow ||
      snapshot.quoteCooldownUntil > renderNow)

  // 1-second ticker strictly scoped to active quote/cooldown timers; cleaned up on unmount/owner change
  useEffect(() => {
    if (!hasActiveCountdown) {
      return
    }

    const timer = setInterval(() => {
      const now = Date.now()
      if (activeOwnerId) {
        getActiveP2pQuoteHandoff(activeOwnerId, now)
      }
      setClockNow(now)
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [hasActiveCountdown, activeOwnerId])

  const handleRecipientQueryChange = useCallback(
    (value: string) => {
      if (!activeOwnerId) return
      updateTransferDraft(activeOwnerId, { recipientQuery: value })
    },
    [activeOwnerId]
  )

  const handleLookupPress = useCallback(async () => {
    if (!activeOwnerId) return
    try {
      await performRecipientLookup(activeOwnerId)
    } catch {
      // Errors and session changes are already handled in the store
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
      // Handled via store state
    } finally {
      submittingQuoteRef.current = false
    }
  }, [activeOwnerId])

  const onSubmitQuote = options?.onSubmitQuote
  const handleConfirmQuote = useCallback(() => {
    if (!activeOwnerId || !onSubmitQuote) return
    const now = Date.now()
    const handoff = getActiveP2pQuoteHandoff(activeOwnerId, now)
    if (handoff) {
      onSubmitQuote(handoff)
    } else {
      setClockNow(now)
    }
  }, [activeOwnerId, onSubmitQuote])

  // --- 1. PREVIEW MODE (Unauthenticated or Merchant Preview) ---
  if (!isLive) {
    return {
      ...previewModel,
      isLive: false,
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
  const liveTransfer = computeTransferEntryViewModel(snapshot, renderNow)
  const liveQuote = computeQuoteReviewViewModel(
    snapshot,
    renderNow,
    Boolean(onSubmitQuote)
  )

  return {
    ...previewModel,
    source: 'api' as const,
    isLive: true,
    ui: paymentUi,
    liveTransfer,
    liveQuote,
    onRecipientQueryChange: handleRecipientQueryChange,
    onLookupPress: handleLookupPress,
    onAmountChange: handleAmountChange,
    onNoteChange: handleNoteChange,
    onRequestQuote: handleRequestQuote,
    onRefreshQuote: handleRefreshQuote,
    onConfirmQuote: handleConfirmQuote,
  }
}

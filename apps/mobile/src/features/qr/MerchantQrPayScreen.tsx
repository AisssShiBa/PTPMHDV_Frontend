import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { ApiError } from '@finvault/api-client'
import {
  buildMerchantPaymentHandoff,
  createIdempotencyKey,
  formatVnd,
  parseVndAmountString
} from './merchantQrPayment'
import type {
  MerchantPaymentHandoff,
  MerchantQrVerifyResult,
  P2pCheckoutResponse,
  P2pQuoteResponse,
  PaymentRecordResponse,
  QrApiPort
} from './types'

interface MerchantQrPayScreenProps {
  api: Pick<QrApiPort, 'p2pQuote' | 'p2pCheckout' | 'verifyPin' | 'confirmPayment' | 'getPaymentById'>
  verified: MerchantQrVerifyResult
  onProceedToPayment?: (handoff: MerchantPaymentHandoff) => void
  onReturnToWallet: () => void
  onCancel: () => void
}

type PayStep = 'AMOUNT' | 'PIN' | 'RESULT'

export function MerchantQrPayScreen({
  api,
  verified,
  onProceedToPayment,
  onReturnToWallet,
  onCancel
}: MerchantQrPayScreenProps) {
  const [step, setStep] = useState<PayStep>('AMOUNT')
  const [amountInput, setAmountInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [quote, setQuote] = useState<P2pQuoteResponse | null>(null)
  const [checkout, setCheckout] = useState<P2pCheckoutResponse | null>(null)
  const [result, setResult] = useState<PaymentRecordResponse | null>(null)
  const [confirmedStatus, setConfirmedStatus] = useState('')
  const [confirmedAmount, setConfirmedAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey())
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const resetConfirmationDraft = () => {
    idempotencyKeyRef.current = createIdempotencyKey()
    setQuote(null)
    setCheckout(null)
    setResult(null)
    setPinInput('')
    setConfirmedStatus('')
    setConfirmedAmount('')
    setError('')
    setStep('AMOUNT')
  }

  const handleAmountChange = (nextAmount: string) => {
    setAmountInput(nextAmount)
    // Any change to amount requires a fresh confirmation & Idempotency-Key.
    idempotencyKeyRef.current = createIdempotencyKey()
    if (quote || checkout) {
      setQuote(null)
      setCheckout(null)
      setPinInput('')
    }
  }

  const handleContinue = async () => {
    if (busy) return
    setError('')
    const parsed = parseVndAmountString(amountInput)
    if (!parsed.ok) {
      setError(parsed.message)
      return
    }

    const handoff = buildMerchantPaymentHandoff(verified, parsed.amount, noteInput)
    if (onProceedToPayment) {
      onProceedToPayment(handoff)
      return
    }

    if (!api.p2pQuote || !api.p2pCheckout) {
      setError('Luồng thanh toán chưa được kết nối (chờ route payment từ Đạt/Khoa).')
      return
    }

    setBusy(true)
    try {
      const quoted = await api.p2pQuote({
        destinationUserId: handoff.destinationUserId,
        destinationOwnerType: handoff.destinationOwnerType,
        amount: handoff.amount
      })
      const created = await api.p2pCheckout(
        {
          destinationUserId: handoff.destinationUserId,
          destinationOwnerType: handoff.destinationOwnerType,
          amount: handoff.amount,
          ...(handoff.note ? { note: handoff.note } : {})
        },
        idempotencyKeyRef.current
      )
      if (!mountedRef.current) return
      setQuote(quoted)
      setCheckout(created)
      setConfirmedAmount(handoff.amount)
      setPinInput('')
      setStep('PIN')
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể tạo giao dịch thanh toán.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const handleConfirmPin = async () => {
    if (busy || !checkout) return
    setError('')
    const trimmedPin = pinInput.trim()
    if (!/^\d{6}$/.test(trimmedPin)) {
      setError('Mã PIN phải gồm đúng 6 chữ số.')
      return
    }
    const parsed = parseVndAmountString(amountInput)
    if (!parsed.ok) {
      setError(parsed.message)
      return
    }
    if (!api.verifyPin || !api.confirmPayment) {
      setError('Luồng xác thực PIN chưa được kết nối.')
      return
    }

    setBusy(true)
    try {
      const pinRes = await api.verifyPin({
        pin: trimmedPin,
        paymentId: checkout.paymentId,
        amount: parsed.amount
      })
      const confirmed = await api.confirmPayment(checkout.paymentId, pinRes.transactionToken)
      const record = api.getPaymentById
        ? await api.getPaymentById(checkout.paymentId).catch(() => null)
        : null
      if (!mountedRef.current) return
      setPinInput('')
      setConfirmedStatus(record?.status ?? confirmed.status)
      setConfirmedAmount(record?.amount ?? parsed.amount)
      setResult(record)
      setStep('RESULT')
    } catch (err) {
      if (!mountedRef.current) return
      setPinInput('')
      setError(err instanceof ApiError ? err.message : 'Không thể xác nhận thanh toán.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const handleRefreshResult = async () => {
    if (busy || !checkout || !api.getPaymentById) return
    setBusy(true)
    setError('')
    try {
      const record = await api.getPaymentById(checkout.paymentId)
      if (!mountedRef.current) return
      setConfirmedStatus(record.status)
      setConfirmedAmount(record.amount)
      setResult(record)
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof ApiError ? err.message : 'Không thể tải trạng thái giao dịch.')
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const receiptAmount = result?.amount ?? confirmedAmount

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{verified.businessName}</Text>
      <Text style={styles.subtitle}>
        Điểm bán: {verified.outletName} ({verified.outletCode})
      </Text>
      <Text style={styles.meta}>Mã Merchant: {verified.merchantId}</Text>
      <Text style={styles.meta}>Mã Điểm bán: {verified.outletId}</Text>

      {step === 'AMOUNT' ? (
        <View style={styles.body}>
          <Text style={styles.label}>Số tiền thanh toán (VND)</Text>
          <TextInput
            editable={!busy}
            keyboardType="numeric"
            onChangeText={handleAmountChange}
            placeholder="Nhập số tiền VND"
            style={styles.input}
            value={amountInput}
          />
          <Text style={styles.label}>Ghi chú (tùy chọn)</Text>
          <TextInput
            editable={!busy}
            maxLength={255}
            onChangeText={setNoteInput}
            placeholder="Nội dung thanh toán"
            style={styles.input}
            value={noteInput}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity
            disabled={busy}
            onPress={() => void handleContinue()}
            style={[styles.primaryBtn, busy && styles.disabled]}
          >
            <Text style={styles.primaryBtnText}>{busy ? 'Đang tạo đơn...' : 'Tiếp tục thanh toán'}</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={busy} onPress={onCancel} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Quét mã khác</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {step === 'PIN' && checkout ? (
        <View style={styles.body}>
          <Text style={styles.summary}>
            Số tiền: {formatVnd(quote?.amount ?? confirmedAmount)} · Phí: {formatVnd(String(quote?.fee ?? '0'))}
          </Text>
          <Text style={styles.meta}>Mã giao dịch: {checkout.paymentId}</Text>
          <Text style={styles.label}>Nhập mã PIN giao dịch (6 số)</Text>
          <TextInput
            editable={!busy}
            keyboardType="numeric"
            maxLength={6}
            onChangeText={setPinInput}
            placeholder="••••••"
            secureTextEntry
            style={styles.input}
            value={pinInput}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity
            disabled={busy}
            onPress={() => void handleConfirmPin()}
            style={[styles.primaryBtn, busy && styles.disabled]}
          >
            <Text style={styles.primaryBtnText}>{busy ? 'Đang xác nhận...' : 'Xác nhận thanh toán'}</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={busy} onPress={resetConfirmationDraft} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Đổi số tiền</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {step === 'RESULT' ? (
        <View style={styles.body}>
          <Text style={styles.resultTitle}>Trạng thái: {confirmedStatus || 'PENDING'}</Text>
          {receiptAmount ? <Text style={styles.summary}>Số tiền: {formatVnd(receiptAmount)}</Text> : null}
          {checkout ? <Text style={styles.meta}>Mã giao dịch: {checkout.paymentId}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {api.getPaymentById ? (
            <TouchableOpacity
              disabled={busy}
              onPress={() => void handleRefreshResult()}
              style={[styles.secondaryBtn, busy && styles.disabled]}
            >
              <Text style={styles.secondaryBtnText}>Kiểm tra lại trạng thái</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={onReturnToWallet} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Quay lại ví</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    gap: 10,
    padding: 16
  },
  title: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '700'
  },
  subtitle: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600'
  },
  meta: {
    color: '#64748b',
    fontSize: 12
  },
  body: {
    gap: 10,
    marginTop: 6
  },
  label: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600'
  },
  input: {
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    color: '#0f172a',
    fontSize: 15,
    padding: 10
  },
  summary: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '600'
  },
  resultTitle: {
    color: '#1456c0',
    fontSize: 16,
    fontWeight: '700'
  },
  primaryBtn: {
    alignItems: 'center',
    backgroundColor: '#1456c0',
    borderRadius: 8,
    paddingVertical: 12
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600'
  },
  secondaryBtn: {
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10
  },
  secondaryBtnText: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600'
  },
  disabled: {
    opacity: 0.55
  },
  error: {
    color: '#b42318',
    fontSize: 13
  }
})

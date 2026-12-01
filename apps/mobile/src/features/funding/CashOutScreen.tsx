import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import {
  formatCashOutFailureReason,
  isCashOutInProgress,
  isCashOutTerminal
} from './cashout.schema'
import { formatVndAmount } from './topup.schema'
import { useCashOutFlow } from './useCashOutFlow'
import type {
  AppForegroundPort,
  CashOutApiPort,
  CashOutPinRequest,
  CashOutRecord,
  CashOutStatus
} from './types'

export interface CashOutScreenProps {
  api: CashOutApiPort
  authUserId?: string
  foregroundPort?: AppForegroundPort
  onRequestPin?: (request: CashOutPinRequest) => Promise<string | null>
  onSettled?: (order: CashOutRecord) => void
  onReturnToWallet?: () => void
}

const CASHOUT_STATUS_LABELS: Record<CashOutStatus, string> = {
  REQUESTED: 'Đã tạo lệnh · Chờ xác nhận PIN',
  HOLDING: 'Đang tạm giữ tiền trong ví',
  PAYOUT_PENDING: 'Đang chờ ngân hàng mô phỏng đối soát',
  SUCCEEDED: 'Rút tiền mô phỏng thành công',
  FAILED: 'Rút tiền mô phỏng thất bại'
}

export function CashOutScreen({
  api,
  authUserId,
  foregroundPort,
  onRequestPin,
  onSettled,
  onReturnToWallet
}: CashOutScreenProps) {
  const [amountInput, setAmountInput] = useState('')
  const [destinationInput, setDestinationInput] = useState('')
  const [pinInput, setPinInput] = useState('')

  const flow = useCashOutFlow({
    api,
    authUserId,
    foregroundPort,
    onRequestPin,
    onSettled
  })

  const formLocked =
    flow.phase === 'CREATING' ||
    flow.phase === 'CONFIRMING' ||
    flow.phase === 'UNKNOWN' ||
    flow.order !== null

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Rút tiền (Mô phỏng)</Text>
      <Text style={styles.subtitle}>
        Tính năng rút tiền mô phỏng đồ án học tập. Lệnh chỉ trừ ví sau khi xác thực PIN bằng mã lệnh rút và ngân hàng mô phỏng chốt kết quả.
      </Text>

      <View style={styles.field}>
        <Text style={styles.label}>Số tiền rút (VND)</Text>
        <TextInput
          editable={!formLocked}
          keyboardType="numeric"
          onChangeText={setAmountInput}
          placeholder="Nhập số tiền nguyên VND"
          style={styles.input}
          value={amountInput}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Đích nhận thử nghiệm (tùy chọn)</Text>
        <TextInput
          editable={!formLocked}
          maxLength={255}
          onChangeText={setDestinationInput}
          placeholder="Không bắt buộc · tối đa 255 ký tự"
          style={styles.input}
          value={destinationInput}
        />
      </View>

      {flow.errorMessage ? <Text style={styles.error}>{flow.errorMessage}</Text> : null}

      {flow.phase === 'CREATING' || flow.phase === 'CONFIRMING' ? (
        <View style={styles.row}>
          <ActivityIndicator size="small" />
          <Text style={styles.body}>
            {flow.phase === 'CREATING' ? 'Đang tạo lệnh rút tiền...' : 'Đang xác nhận lệnh rút tiền...'}
          </Text>
        </View>
      ) : null}

      {!flow.order ? (
        <TouchableOpacity
          disabled={flow.phase === 'CREATING'}
          onPress={() => void flow.create({ amount: amountInput, destination: destinationInput })}
          style={[styles.primaryBtn, flow.phase === 'CREATING' && styles.disabled]}
        >
          <Text style={styles.primaryBtnText}>
            {flow.phase === 'UNKNOWN' ? 'Thử lại tạo lệnh rút' : 'Tạo lệnh rút tiền (Mô phỏng)'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {flow.order ? (
        <View style={styles.statusBox}>
          <Text style={styles.statusTitle}>{CASHOUT_STATUS_LABELS[flow.order.status]}</Text>
          <Text style={styles.body}>Số tiền: {formatVndAmount(flow.order.amount)}</Text>
          <Text style={styles.meta}>Mã lệnh rút (cashout.id): {flow.order.id}</Text>
          {flow.order.destination ? (
            <Text style={styles.meta}>Đích nhận: {flow.order.destination}</Text>
          ) : null}

          {flow.order.status === 'PAYOUT_PENDING' ? (
            <Text style={styles.infoNote}>
              Giao dịch đang chờ đối soát. Tiền đang được tạm giữ và không tự giải tỏa cho đến khi máy chủ nhận kết quả cuối.
            </Text>
          ) : null}

          {flow.order.status === 'FAILED' ? (
            <Text style={styles.error}>{formatCashOutFailureReason(flow.order.failureReason)}</Text>
          ) : null}

          {flow.canConfirm ? (
            <View style={styles.confirmBlock}>
              {!onRequestPin ? (
                <TextInput
                  editable={flow.phase !== 'CONFIRMING'}
                  keyboardType="numeric"
                  maxLength={6}
                  onChangeText={setPinInput}
                  placeholder="Nhập mã PIN 6 số"
                  secureTextEntry
                  style={styles.input}
                  value={pinInput}
                />
              ) : null}
              <TouchableOpacity
                disabled={flow.phase === 'CONFIRMING'}
                onPress={() => {
                  const enteredPin = pinInput
                  setPinInput('')
                  void flow.confirmWithSharedPin(enteredPin)
                }}
                style={[styles.primaryBtn, flow.phase === 'CONFIRMING' && styles.disabled]}
              >
                <Text style={styles.primaryBtnText}>Xác nhận bằng mã PIN</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {isCashOutInProgress(flow.order.status) || flow.phase === 'UNKNOWN' ? (
            <TouchableOpacity onPress={() => void flow.reconcile()} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Kiểm tra lại trạng thái</Text>
            </TouchableOpacity>
          ) : null}

          {isCashOutTerminal(flow.order.status) ? (
            <TouchableOpacity
              onPress={() => {
                setAmountInput('')
                setDestinationInput('')
                setPinInput('')
                flow.resetCashOutFlow()
              }}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Tạo lệnh rút mới</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {onReturnToWallet ? (
        <TouchableOpacity onPress={onReturnToWallet} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Quay lại ví</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    gap: 12,
    padding: 16
  },
  title: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '700'
  },
  subtitle: {
    color: '#475569',
    fontSize: 13
  },
  field: {
    gap: 6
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
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  statusBox: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 12
  },
  statusTitle: {
    color: '#1456c0',
    fontSize: 15,
    fontWeight: '700'
  },
  infoNote: {
    backgroundColor: '#fef3c7',
    borderRadius: 6,
    color: '#92400e',
    fontSize: 13,
    padding: 8
  },
  confirmBlock: {
    gap: 8
  },
  body: {
    color: '#334155',
    fontSize: 14
  },
  meta: {
    color: '#64748b',
    fontSize: 12
  },
  error: {
    color: '#b42318',
    fontSize: 13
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
  }
})

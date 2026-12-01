import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { TOPUP_PRESETS, formatVndAmount, isTopupTerminal } from './topup.schema'
import { useTopupFlow } from './useTopupFlow'
import type { AppForegroundPort, ExternalBrowserPort, TopupApiPort, TopupRecord, TopupStatus } from './types'

export interface TopupScreenProps {
  api: TopupApiPort
  browser?: ExternalBrowserPort
  foregroundPort?: AppForegroundPort
  approvedVnpayUrl?: string
  onReturnToWallet?: () => void
  onApproved?: (record: TopupRecord) => void
}

const TOPUP_STATUS_LABELS: Record<TopupStatus, string> = {
  PENDING: 'Đang chờ thanh toán',
  PROCESSING: 'Đang xử lý giao dịch',
  APPROVED: 'Nạp tiền thành công',
  FAILED: 'Thanh toán thất bại',
  REJECTED: 'Đơn nạp tiền bị từ chối',
  EXPIRED: 'Đơn nạp tiền đã hết hạn'
}

export function TopupScreen({
  api,
  browser,
  foregroundPort,
  approvedVnpayUrl,
  onReturnToWallet,
  onApproved
}: TopupScreenProps) {
  const [amountInput, setAmountInput] = useState('')
  const flow = useTopupFlow({
    api,
    browser,
    foregroundPort,
    approvedVnpayUrl,
    onApproved
  })

  const locked = flow.phase === 'CREATING' || flow.phase === 'REDIRECTING' || flow.phase === 'POLLING'
  const showStatusCard = Boolean(flow.topupId || flow.record || flow.phase === 'UNKNOWN')

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Nạp tiền qua VNPAY</Text>
      <Text style={styles.subtitle}>
        Số tiền từ 10.000đ đến 100.000.000đ. Kết quả chỉ xác nhận khi máy chủ nhận được thông báo hợp lệ.
      </Text>

      <View style={styles.presets}>
        {TOPUP_PRESETS.map((preset) => (
          <TouchableOpacity
            key={preset}
            disabled={locked || flow.phase === 'UNKNOWN'}
            onPress={() => setAmountInput(preset)}
            style={[
              styles.presetChip,
              amountInput === preset && styles.presetActive,
              (locked || flow.phase === 'UNKNOWN') && styles.disabled
            ]}
          >
            <Text style={styles.presetText}>{formatVndAmount(preset)}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        editable={!locked && flow.phase !== 'UNKNOWN'}
        keyboardType="numeric"
        onChangeText={setAmountInput}
        placeholder="Nhập số tiền VND"
        style={styles.input}
        value={amountInput}
      />

      {flow.errorMessage ? <Text style={styles.error}>{flow.errorMessage}</Text> : null}

      {flow.phase === 'CREATING' ? (
        <View style={styles.row}>
          <ActivityIndicator size="small" />
          <Text style={styles.body}>Đang tạo đơn nạp tiền...</Text>
        </View>
      ) : null}

      {showStatusCard ? (
        <View style={styles.statusBox}>
          {flow.topupId ? <Text style={styles.meta}>Mã đơn (topupId): {flow.topupId}</Text> : null}
          {flow.record ? (
            <>
              <Text style={styles.statusTitle}>{TOPUP_STATUS_LABELS[flow.record.status]}</Text>
              <Text style={styles.body}>Số tiền: {formatVndAmount(flow.record.amount)}</Text>
              <Text style={styles.meta}>Mã tham chiếu: {flow.record.code}</Text>
              {flow.record.rejectReason ? (
                <Text style={styles.error}>Lý do: {flow.record.rejectReason}</Text>
              ) : null}
            </>
          ) : flow.phase === 'UNKNOWN' ? (
            <Text style={styles.statusTitle}>Chưa rõ kết quả giao dịch</Text>
          ) : (
            <Text style={styles.body}>Đang chờ kết quả từ máy chủ...</Text>
          )}
        </View>
      ) : null}

      {flow.phase === 'IDLE' || flow.phase === 'ERROR' || flow.phase === 'UNKNOWN' ? (
        <TouchableOpacity
          disabled={locked}
          onPress={() => void flow.startTopup(amountInput)}
          style={[styles.primaryBtn, locked && styles.disabled]}
        >
          <Text style={styles.primaryBtnText}>
            {flow.phase === 'UNKNOWN' ? 'Thử lại yêu cầu nạp tiền' : 'Tạo đơn & Mở VNPAY'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {flow.topupId && (!flow.record || !isTopupTerminal(flow.record.status)) ? (
        <TouchableOpacity
          onPress={() => void flow.refreshStatus()}
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>Kiểm tra lại trạng thái</Text>
        </TouchableOpacity>
      ) : null}

      {flow.record && isTopupTerminal(flow.record.status) ? (
        <TouchableOpacity onPress={flow.resetTopupFlow} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Tạo giao dịch nạp mới</Text>
        </TouchableOpacity>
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
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  presetChip: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  presetActive: {
    borderColor: '#1456c0'
  },
  presetText: {
    color: '#0f172a',
    fontSize: 13,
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
    gap: 4,
    padding: 12
  },
  statusTitle: {
    color: '#1456c0',
    fontSize: 15,
    fontWeight: '700'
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

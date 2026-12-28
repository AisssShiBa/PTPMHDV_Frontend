import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Check, Tag, Ticket, X } from 'lucide-react-native'
import { Button } from '../../components/Button'
import { formatVnd } from '../../lib/money'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'
import {
  claimVoucher,
  formatVoucherBenefit,
  formatVoucherDate,
  getMyVouchers,
  previewVoucher,
  voucherErrorMessage,
} from './voucher.adapter'
import type { UserVoucher, VoucherPaymentType, VoucherPreviewResponse } from './voucher.types'

export type SelectedVoucherInfo = {
  code: string
  preview: VoucherPreviewResponse
}

export function VoucherPickerModal({
  visible,
  paymentType,
  amount,
  selectedCode,
  onSelect,
  onClear,
  onClose,
}: {
  visible: boolean
  paymentType: VoucherPaymentType
  amount: string
  selectedCode: string | null
  onSelect: (info: SelectedVoucherInfo) => void
  onClear: () => void
  onClose: () => void
}) {
  const [vouchers, setVouchers] = useState<UserVoucher[]>([])
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [error, setError] = useState('')

  const loadVouchers = useCallback(async () => {
    if (!/^[1-9]\d*$/.test(amount)) return
    setLoading(true)
    setError('')
    try {
      const list = await getMyVouchers({ status: 'CLAIMED', paymentType, amount })
      setVouchers(list)
    } catch (caught) {
      setError(voucherErrorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [amount, paymentType])

  useEffect(() => {
    if (visible) {
      void Promise.resolve().then(() => {
        setManualCode('')
        void loadVouchers()
      })
    }
  }, [visible, loadVouchers])

  const applyCode = useCallback(async (rawCode: string, claimFirst = false) => {
    const code = rawCode.trim().toUpperCase()
    if (!code || applying) return
    setApplying(true)
    setError('')
    try {
      if (claimFirst) {
        try {
          await claimVoucher(code)
        } catch {
          // Ignore if already claimed; preview will validate eligibility.
        }
      }
      const preview = await previewVoucher({ voucherCode: code, paymentType, amount })
      if (!preview.eligible) {
        setError(preview.reason || voucherErrorMessage({ code: preview.errorCode }))
        return
      }
      onSelect({ code, preview })
      onClose()
    } catch (caught) {
      setError(voucherErrorMessage(caught))
    } finally {
      setApplying(false)
    }
  }, [amount, applying, onClose, onSelect, paymentType])

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ticket size={20} color={colors.primary} />
              <Text style={styles.title}>Chọn mã ưu đãi</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={styles.closeBtn}>
              <X size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.codeRow}>
            <View style={styles.codeInputWrap}>
              <Tag size={16} color={colors.textMuted} />
              <TextInput
                value={manualCode}
                onChangeText={(v) => { setManualCode(v.toUpperCase()); setError('') }}
                placeholder="Nhập mã voucher…"
                autoCapitalize="characters"
                style={styles.codeInput}
                editable={!applying}
              />
            </View>
            <Button
              label="Áp dụng"
              variant="secondary"
              loading={applying}
              disabled={!manualCode.trim() || applying}
              onPress={() => void applyCode(manualCode, true)}
            />
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.muted}>Đang tải voucher khả dụng…</Text>
              </View>
            ) : vouchers.length === 0 ? (
              <View style={styles.centerBox}>
                <Text style={styles.muted}>Bạn chưa có voucher khả dụng cho giao dịch này.</Text>
                <Text style={styles.caption}>Hãy nhập mã ở trên hoặc vào mục Kho Voucher để lưu mã mới.</Text>
              </View>
            ) : (
              vouchers.map((item) => {
                const evaluation = item.evaluation
                const eligible = evaluation?.eligible ?? item.eligible ?? true
                const discountAmount = evaluation?.discountAmount ?? item.discountAmount
                const reason = evaluation?.reason ?? item.reason
                const isSelected = selectedCode === item.voucher.code

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    disabled={!eligible || applying}
                    onPress={() => void applyCode(item.voucher.code)}
                    style={[
                      styles.voucherCard,
                      isSelected && styles.voucherSelected,
                      !eligible && styles.voucherDisabled,
                    ]}
                  >
                    <View style={styles.voucherTop}>
                      <View style={styles.codeBadge}>
                        <Text style={styles.codeBadgeText}>{item.voucher.code}</Text>
                      </View>
                      {isSelected ? <Check size={18} color={colors.primary} /> : null}
                    </View>
                    <Text style={styles.voucherTitle}>{item.voucher.title}</Text>
                    <Text style={styles.voucherBenefit}>{formatVoucherBenefit(item.voucher)}</Text>
                    <Text style={styles.caption}>
                      Đơn tối thiểu {formatVnd(item.voucher.minOrderAmount.replace(/\.00$/, ''))} · HSD {formatVoucherDate(item.voucher.endAt)}
                    </Text>
                    {eligible && discountAmount && /^\d+/.test(discountAmount) && discountAmount !== '0' ? (
                      <Text style={styles.savingText}>
                        Tiết kiệm {formatVnd(discountAmount.replace(/\.00$/, ''))} cho đơn này
                      </Text>
                    ) : null}
                    {!eligible && reason ? <Text style={styles.ineligibleText}>{reason}</Text> : null}
                  </Pressable>
                )
              })
            )}
          </ScrollView>

          {selectedCode ? (
            <Button
              label="Bỏ chọn voucher"
              variant="secondary"
              disabled={applying}
              onPress={() => { onClear(); onClose() }}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    maxHeight: '82%',
    gap: spacing.md,
  },
  handle: { width: 40, height: 4, borderRadius: radii.pill, backgroundColor: colors.border, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.sectionTitle, color: colors.text },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  codeInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.inputMinHeight,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    backgroundColor: colors.background,
  },
  codeInput: { ...typography.body, flex: 1, color: colors.text },
  list: { maxHeight: 360 },
  listContent: { gap: spacing.sm, paddingBottom: spacing.sm },
  centerBox: { paddingVertical: spacing.xl, alignItems: 'center', gap: spacing.xs },
  voucherCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: spacing.xs,
  },
  voucherSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft, borderWidth: 1.5 },
  voucherDisabled: { opacity: 0.55 },
  voucherTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  codeBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.small,
  },
  codeBadgeText: { ...typography.caption, fontWeight: '700', color: colors.primary },
  voucherTitle: { ...typography.label, color: colors.text },
  voucherBenefit: { ...typography.caption, fontWeight: '600', color: colors.primary },
  savingText: { ...typography.caption, fontWeight: '600', color: colors.success },
  ineligibleText: { ...typography.caption, color: colors.error },
  muted: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  caption: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.error },
})

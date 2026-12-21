import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { X } from 'lucide-react-native'
import { colors, radii, spacing, typography } from '../theme/tokens'

export function AmountField({
  value,
  onChange,
  onFocus,
  label,
  hint,
  centered = false,
}: {
  value: string
  onChange: (value: string) => void
  onFocus?: () => void
  label: string
  hint?: string
  centered?: boolean
}) {
  const formatted = /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : value
  const hasValue = Boolean(value.trim())
  return (
    <View style={styles.root}>
      <View style={styles.labels}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <View style={[styles.control, centered && styles.focused]}>
        <TextInput
          accessibilityLabel={label}
          inputMode="numeric"
          value={formatted}
          onFocus={onFocus}
          onChangeText={(text) => onChange(text.replace(/[^\d]/g, ''))}
          style={[styles.input, centered && styles.centered]}
          placeholder="0 đ"
          placeholderTextColor={colors.textMuted}
        />
        {hasValue ? <Text style={styles.currency}>₫</Text> : null}
        {hasValue ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa số tiền"
            onPress={() => onChange('')}
            style={styles.clear}
          >
            <X size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  labels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  label: { ...typography.caption, color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  focused: { borderColor: colors.primary, borderWidth: 2 },
  input: {
    ...typography.amount,
    fontSize: 26,
    lineHeight: 32,
    color: colors.primary,
    flex: 1,
    minWidth: 0,
    paddingVertical: spacing.sm,
  },
  centered: { textAlign: 'center', color: colors.primary },
  currency: { ...typography.amount, fontSize: 24, lineHeight: 30, color: colors.primary },
  clear: { height: 44, width: 32, alignItems: 'center', justifyContent: 'center' },
})

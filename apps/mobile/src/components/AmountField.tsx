import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { X } from 'lucide-react-native'
import { colors, radii, spacing, typography } from '../theme/tokens'

export function AmountField({ value, onChange, label, hint, centered = false }: { value: string; onChange: (value: string) => void; label: string; hint?: string; centered?: boolean }) {
  const formatted = /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : value
  return (
    <View style={styles.root}>
      <View style={styles.labels}><Text style={styles.label}>{label}</Text>{hint ? <Text style={styles.hint}>{hint}</Text> : null}</View>
      <View style={[styles.control, centered && styles.focused]}>
        <TextInput accessibilityLabel={label} inputMode="numeric" value={formatted} onChangeText={(text) => onChange(text.replace(/[^\d]/g, ''))} style={[styles.input, centered && styles.centered]} placeholder="0" placeholderTextColor={colors.textMuted} />
        <Text style={styles.currency}>₫</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Xóa số tiền" onPress={() => onChange('')} style={styles.clear}><X size={16} color={colors.textMuted} /></Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  labels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  label: { ...typography.caption, color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted },
  control: { flexDirection: 'row', alignItems: 'center', minHeight: 62, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
  focused: { borderColor: colors.primary, borderWidth: 1.5 },
  input: { ...typography.amount, fontSize: 24, color: colors.text, flex: 1, minWidth: 0, paddingVertical: spacing.md },
  centered: { textAlign: 'center', color: colors.primary },
  currency: { ...typography.body, color: colors.textMuted },
  clear: { height: 44, width: 32, alignItems: 'center', justifyContent: 'center' },
})

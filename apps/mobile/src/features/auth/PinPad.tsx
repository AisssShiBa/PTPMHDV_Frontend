import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Delete, ShieldCheck } from 'lucide-react-native'
import { colors, radii, spacing, typography } from '../../theme/tokens'

// Store only a count of taps, never the entered PIN digits.
export function PinPad({ digits, disabled = false, onContinue, label }: { digits: readonly string[]; disabled?: boolean; onContinue: () => void; label: string }) {
  const [count, setCount] = useState(0)
  return (
    <View style={styles.root}>
      <View accessible accessibilityLabel={`Đã nhập ${count} trên 6 số mẫu`} style={styles.dots}>
        {[0, 1, 2, 3, 4, 5].map((index) => <View key={index} style={[styles.dot, index < count && styles.filled]} />)}
      </View>
      <View style={styles.keys}>
        {digits.map((digit, index) => digit ? (
          <Pressable key={digit} accessibilityRole="button" accessibilityLabel={digit === '⌫' ? 'Xóa một số mẫu' : `Số ${digit}`} accessibilityState={{ disabled }} disabled={disabled} onPress={() => setCount((value) => digit === '⌫' ? Math.max(0, value - 1) : Math.min(6, value + 1))} style={({ pressed }) => [styles.key, pressed && styles.pressed, disabled && styles.disabled]}>
          {digit === '⌫' ? <Delete size={20} color={colors.text} strokeWidth={1.6} /> : <Text style={styles.keyLabel}>{digit}</Text>}
          </Pressable>
        ) : <View key={`space-${index}`} style={[styles.space, { alignItems: 'center', justifyContent: 'center' }]}><ShieldCheck size={18} color={colors.textMuted} /></View>)}
      </View>
      <Button label={label} disabled={disabled || count !== 6} onPress={() => { setCount(0); onContinue() }} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  dot: { width: 14, height: 14, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.inputBorder },
  filled: { backgroundColor: colors.primary, borderColor: colors.primary },
  caption: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  key: { width: '31%', minHeight: 52, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radii.small },
  space: { width: '31%' },
  keyLabel: { ...typography.screenTitle, color: colors.text },
  pressed: { backgroundColor: colors.border },
  disabled: { opacity: 0.5 },
})

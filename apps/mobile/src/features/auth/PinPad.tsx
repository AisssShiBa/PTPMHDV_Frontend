import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button } from '../../components/Button'
import { Delete, ShieldCheck } from 'lucide-react-native'
import { colors, radii, sizes, spacing, typography } from '../../theme/tokens'

const pinKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'] as const

type PinPadProps = {
  digits?: readonly string[]
  disabled?: boolean
  busy?: boolean
  layout?: 'default' | 'manage' | 'sheet'
  label: string
} & ({ mode?: 'preview'; onContinue: () => void } | { mode: 'live'; onContinue: (pin: string) => void })

export function PinPad(props: PinPadProps) {
  const { digits = pinKeys, disabled = false, busy = false, layout = 'default', label } = props
  const live = props.mode === 'live'
  const [entry, setEntry] = useState('')
  const blocked = disabled || busy
  const count = entry.length
  return (
    <View style={[styles.root, layout === 'manage' && styles.manage]}>
      <View accessible accessibilityLabel={`Đã nhập ${count} trên 6 số${live ? '' : ' mẫu'}`} style={[styles.dots, layout === 'manage' && styles.manageDots, layout === 'sheet' && styles.sheetDots]}>
        {[0, 1, 2, 3, 4, 5].map((index) => <View key={index} style={[styles.dot, index < count && styles.filled]} />)}
      </View>
      <View style={[styles.keys, layout !== 'default' && styles.insetKeys]}>
        {digits.map((digit, index) => digit ? (
          <Pressable key={digit} accessibilityRole="button" accessibilityLabel={digit === '⌫' ? 'Xóa một số' : `Số ${digit}`} accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={() => setEntry((value) => {
            if (digit === '⌫') return value.slice(0, -1)
            return value.length < 6 && /^\d$/.test(digit) ? value + (live ? digit : '•') : value
          })} style={({ pressed }) => [styles.key, layout === 'manage' && styles.manageKey, layout === 'sheet' && styles.sheetKey, pressed && styles.pressed, blocked && styles.disabled]}>
          {digit === '⌫' ? <Delete size={20} color={colors.text} strokeWidth={1.6} /> : <Text style={styles.keyLabel}>{digit}</Text>}
          </Pressable>
        ) : <View key={`space-${index}`} style={[styles.space, { alignItems: 'center', justifyContent: 'center' }]}><ShieldCheck size={18} color={colors.textMuted} /></View>)}
      </View>
      <Button label={label} disabled={blocked || count !== 6} loading={busy} onPress={() => {
        if (blocked || count !== 6) return
        setEntry('')
        if (props.mode === 'live') props.onContinue(entry)
        else props.onContinue()
      }} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  manage: { flexGrow: 1, justifyContent: 'space-between' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  manageDots: { paddingVertical: spacing.xxl, marginBottom: 'auto' },
  sheetDots: { paddingVertical: spacing.sm },
  dot: { width: 14, height: 14, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.inputBorder },
  filled: { backgroundColor: colors.primary, borderColor: colors.primary },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  insetKeys: { marginHorizontal: spacing.lg },
  key: { width: '31%', minHeight: 52, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radii.small },
  manageKey: { minHeight: 56, borderRadius: radii.card },
  sheetKey: { minHeight: sizes.minimumTouchTarget, borderRadius: radii.control, backgroundColor: '#EAF6FD', borderWidth: 1, borderColor: '#D3EBFA' },
  space: { width: '31%' },
  keyLabel: { ...typography.screenTitle, color: colors.text },
  pressed: { backgroundColor: colors.border },
  disabled: { opacity: 0.5 },
})

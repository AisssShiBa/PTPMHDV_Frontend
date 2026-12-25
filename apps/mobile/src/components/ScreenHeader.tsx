import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowLeft, CircleHelp } from 'lucide-react-native'
import { colors, radii, spacing, typography } from '../theme/tokens'

export function ScreenHeader({ title, onBack, onInspect, right, centered = true, badge = false }: {
  title: string; onBack?: () => void; onInspect?: () => void; right?: ReactNode; centered?: boolean; badge?: boolean
}) {
  return (
    <View style={styles.root}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.icon}><ArrowLeft size={20} color={colors.text} strokeWidth={1.8} /></Pressable> : null}
      <View style={[styles.heading, centered && styles.center]}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, (Boolean(onBack) || title.length > 19) && styles.compactTitle]}>{title}</Text>
        {badge ? <Pressable accessibilityLabel="Bản mô phỏng" onLongPress={onInspect} delayLongPress={700}><Text style={styles.badge}>Mô phỏng</Text></Pressable> : null}
      </View>
      {right ?? (onBack ? <View style={styles.help}><CircleHelp size={18} color={colors.textMuted} strokeWidth={1.6} /></View> : null)}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 60, backgroundColor: colors.background },
  heading: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  center: { justifyContent: 'center' },
  title: { ...typography.screenTitle, color: colors.text, flexShrink: 1 },
  compactTitle: { fontSize: 17, lineHeight: 24 },
  badge: { ...typography.caption, fontSize: 10, lineHeight: 14, color: colors.warning, backgroundColor: colors.warningBackground, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radii.pill, overflow: 'hidden' },
  icon: { width: 44, height: 44, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  help: { width: 36, alignItems: 'center' },
})

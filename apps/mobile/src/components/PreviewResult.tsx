import { StyleSheet, Text, View } from 'react-native'
import type { FeatureScaffoldModel } from '../lib/featureScaffold'
import type { PreviewVariant } from '../lib/previewTypes'
import { colors, radii, typography } from '../theme/tokens'
import { CircleCheck, Clock3, CircleX, WifiOff } from 'lucide-react-native'
import { PreviewCard, PreviewRows } from './PreviewLayout'

export function PreviewResult({ model, variants, details = true }: { model: FeatureScaffoldModel; variants: readonly PreviewVariant[]; details?: boolean }) {
  const selected = variants.find((item) => item.value === model.draft.resultVariant) ?? variants[0]
  if (!selected) return null
  const StatusIcon = selected.tone === 'success' ? CircleCheck : selected.tone === 'warning' ? Clock3 : selected.tone === 'error' ? CircleX : WifiOff
  return (
    <>
      <View style={styles.hero}>
        <View accessible={false} style={[styles.icon, styles[selected.tone]]}><StatusIcon size={36} color={selected.tone === 'success' ? colors.success : selected.tone === 'error' ? colors.error : selected.tone === 'warning' ? colors.warning : colors.primary} strokeWidth={1.8} /></View>
        <Text accessibilityRole="header" style={styles.title}>{selected.title}</Text>
        {selected.amount ? <Text style={styles.amount}>{selected.amount}</Text> : null}
        <Text style={styles.message}>{selected.message}</Text>
      </View>
      {details ? <PreviewCard><PreviewRows rows={model.page.rows?.filter((row) => !row.label.toLowerCase().includes('trạng thái')).map((row) => ({ ...row, label: row.label.replace(' mẫu', '').replace(' minh họa', '') }))} /></PreviewCard> : null}
    </>
  )
}

const styles = StyleSheet.create({
  caption: { ...typography.caption, color: colors.textMuted },
  hero: { alignItems: 'center', paddingVertical: 28, gap: 12 },
  icon: { height: 64, width: 64, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  symbol: { ...typography.balance },
  title: { ...typography.screenTitle, fontSize: 18, lineHeight: 26, color: colors.text, textAlign: 'center' },
  amount: { ...typography.balance, color: colors.text, textAlign: 'center' },
  message: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  badge: { ...typography.caption, color: colors.primary },
  success: { backgroundColor: colors.successBackground, color: colors.success },
  warning: { backgroundColor: colors.warningBackground, color: colors.warning },
  error: { backgroundColor: colors.errorBackground, color: colors.error },
  neutral: { backgroundColor: colors.primarySoft, color: colors.primary },
})

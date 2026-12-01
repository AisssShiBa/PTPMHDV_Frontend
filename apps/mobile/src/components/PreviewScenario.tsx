import { StyleSheet, Text, View } from 'react-native'
import type { FeatureScaffoldModel } from '../lib/featureScaffold'
import type { PreviewVariant } from '../lib/previewTypes'
import { colors, radii, spacing, typography } from '../theme/tokens'

export function PreviewScenario({ model, variants, field = 'previewVariant' }: { model: FeatureScaffoldModel; variants: readonly PreviewVariant[]; field?: string }) {
  const selected = variants.find((item) => item.value === model.draft[field]) ?? variants[0]
  if (!selected || selected.value === variants[0]?.value) return null
  return (
    <View style={styles.stack}>
      <View style={[styles.card, styles[selected.tone]]}>
        <Text accessibilityRole="header" style={styles.title}>{selected.title}</Text>
        <Text style={styles.body}>{selected.message}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  caption: { ...typography.caption, color: colors.textMuted },
  card: { padding: spacing.lg, borderRadius: radii.card, gap: spacing.sm },
  title: { ...typography.button, color: colors.text },
  body: { ...typography.label, color: colors.text },
  success: { backgroundColor: colors.successBackground },
  warning: { backgroundColor: colors.warningBackground },
  error: { backgroundColor: colors.errorBackground },
  neutral: { backgroundColor: colors.primarySoft },
})

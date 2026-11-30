import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { FeatureScaffoldModel, ScaffoldNavigation } from '../lib/featureScaffold'
import type { PreviewChoice } from '../lib/previewTypes'
import { colors, radii, sizes, spacing, typography } from '../theme/tokens'
import { Button } from './Button'
import { Screen } from './Screen'
import { TextField } from './TextField'
import { ScreenHeader } from './ScreenHeader'
import { PreviewInspector, type InspectorGroup } from './PreviewInspector'

export function PreviewLayout({ model, children, navigation = {}, showActions = false, operation = false, title, actionLabel, actionDisabled = false, scenarios = [], footer, headerRight }: {
  model: FeatureScaffoldModel; children: ReactNode; navigation?: ScaffoldNavigation; showActions?: boolean; operation?: boolean
  title?: string; actionLabel?: string; actionDisabled?: boolean; scenarios?: readonly InspectorGroup[]; footer?: ReactNode; headerRight?: ReactNode
}) {
  const [inspect, setInspect] = useState(false)
  const { onBack, onNext, actions } = navigation
  const resultActions = showActions ? actions?.filter((item) => item.label.includes('Về Ví') || item.label.includes('Lịch sử')) : []
  const controls = footer ?? (operation ? <Button label={actionLabel ?? model.page.action ?? 'Tiếp tục'} disabled={!onNext || actionDisabled} onPress={onNext} />
    : resultActions?.length ? <View style={styles.stack}>{resultActions.map((item, index) => <Button key={item.label} label={item.label.replace(' (mẫu)', '')} variant={index === 0 ? 'primary' : 'secondary'} onPress={item.onPress} />)}</View>
      : onNext ? <Button label={actionLabel ?? 'Xem lịch sử giao dịch'} onPress={onNext} /> : null)
  return (
    <Screen avoidKeyboard contentContainerStyle={styles.content} testID="stitch-preview-screen"
      header={<ScreenHeader title={title ?? model.page.title} onBack={onBack} onInspect={() => setInspect(true)} centered={Boolean(onBack)} right={headerRight} />}
      footer={model.status === 'success' && controls ? <View style={styles.footerBar}>{controls}</View> : undefined}>
      <PreviewInspector visible={inspect} onClose={() => setInspect(false)} model={model} groups={scenarios} actions={navigation.actions} />
      {model.status === 'loading' ? <PreviewSkeleton /> : model.status === 'error' ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.error}>Không thể tải nội dung.</Text>
          <Button label="Thử lại bản mẫu" onPress={() => model.setStatus('success')} />
        </View>
      ) : model.status === 'empty' ? <View style={styles.card}><Text style={styles.body}>{model.page.emptyMessage ?? 'Chưa có dữ liệu để hiển thị.'}</Text></View> : children}
      <Text style={styles.footer}>FinVault · Đồ án mô phỏng ví điện tử, không phải dịch vụ tài chính thật.</Text>
    </Screen>
  )
}

export function PreviewCard({ title, children, soft = false }: { title?: string; children: ReactNode; soft?: boolean }) {
  return <View style={[styles.card, soft && styles.soft]}>{title ? <Text accessibilityRole="header" style={styles.section}>{title}</Text> : null}{children}</View>
}

export function PreviewRows({ rows }: { rows?: readonly { label: string; value: string }[] }) {
  return <View style={styles.stack}>{rows?.map((row) => <View key={row.label} style={styles.row}><Text style={styles.rowLabel}>{row.label}</Text><Text selectable style={styles.value}>{row.value}</Text></View>)}</View>
}

export function PreviewFields({ model, ids, initialValues = {} }: { model: FeatureScaffoldModel; ids?: readonly string[]; initialValues?: Readonly<Record<string, string>> }) {
  return <View style={styles.stack}>{model.page.fields?.filter((field) => !ids || ids.includes(field.id)).map((field) => (
    <TextField key={field.id} label={field.label} hint={field.hint} placeholder={field.placeholder} value={model.draft[field.id] ?? initialValues[field.id] ?? ''} onChangeText={(value) => model.setField(field.id, value)} inputMode={field.kind === 'amount' ? 'numeric' : undefined} keyboardType={field.kind === 'phone' ? 'phone-pad' : field.kind === 'email' ? 'email-address' : 'default'} autoCorrect={false} autoCapitalize="none" />
  ))}</View>
}

export function PreviewChoices({ options, value, onChange }: { options: readonly PreviewChoice[]; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.choices}>
      {options.map((option) => (
        <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: value === option.value }} onPress={() => onChange(option.value)} style={({ pressed }) => [styles.choice, value === option.value && styles.selected, pressed && styles.pressed]}>
          <Text style={value === option.value ? styles.selectedText : styles.choiceText}>{option.label}</Text>
          {option.detail ? <Text style={value === option.value ? styles.selectedText : styles.caption}>{option.detail}</Text> : null}
        </Pressable>
      ))}
    </View>
  )
}

export function PreviewSkeleton() {
  return <View accessible accessibilityLabel="Đang tải nội dung" accessibilityState={{ busy: true }} style={styles.card}>{[0, 1, 2, 3].map((key) => <View key={key} style={styles.skeleton} />)}</View>
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  footerBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.background, gap: spacing.sm },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.screenTitle, color: colors.text, flexShrink: 1 },
  badge: { ...typography.caption, color: colors.warning, backgroundColor: colors.warningBackground, padding: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  caption: { ...typography.caption, color: colors.textMuted },
  inspect: { minHeight: sizes.minimumTouchTarget, justifyContent: 'center' },
  link: { ...typography.label, color: colors.primary },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.border },
  soft: { backgroundColor: colors.primarySoft },
  section: { ...typography.sectionTitle, color: colors.text },
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.md },
  rowLabel: { ...typography.label, color: colors.textMuted, flex: 1, minWidth: 100 },
  value: { ...typography.label, color: colors.text, flex: 1, minWidth: 120, textAlign: 'right', fontVariant: ['tabular-nums'] },
  body: { ...typography.body, color: colors.text },
  error: { ...typography.body, color: colors.error },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radii.small, minHeight: 40, minWidth: 56, flexBasis: '22%', paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flexGrow: 1 },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { ...typography.caption, color: colors.textMuted },
  selectedText: { ...typography.caption, color: colors.primary },
  pressed: { opacity: 0.7 },
  skeleton: { height: 32, borderRadius: radii.small, backgroundColor: colors.disabled },
  footer: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
})

import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import type { FeatureScaffoldModel, ScaffoldNavigation, ScaffoldStatus } from '../lib/featureScaffold'
import { colors, radii, spacing, typography } from '../theme/tokens'
import { Button } from './Button'
import { Screen } from './Screen'
import { TextField } from './TextField'

const states: readonly { value: ScaffoldStatus; label: string }[] = [
  { value: 'success', label: 'Có dữ liệu' },
  { value: 'loading', label: 'Đang tải' },
  { value: 'empty', label: 'Rỗng' },
  { value: 'error', label: 'Lỗi' },
]

export function FeatureScaffold({
  model, onBack, backLabel = 'Quay lại', onExit, actions, onNext, nextLabel, onItemPress,
}: { model: FeatureScaffoldModel } & ScaffoldNavigation) {
  const { page, status } = model
  return (
    <Screen testID="feature-scaffold">
      <View style={styles.controls}>
        {onBack ? <Button label={backLabel} variant="secondary" onPress={onBack} /> : null}
        {onExit ? <Button label="Thoát bản mẫu" variant="secondary" onPress={onExit} /> : null}
      </View>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>BẢN MẪU MOBILE</Text>
        <Text style={styles.body}>Dữ liệu minh họa. Thao tác tại đây không gửi yêu cầu giao dịch.</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>{page.title}</Text>
      <Text style={styles.body}>{page.description}</Text>
      {actions?.length ? (
        <View style={styles.controls}>
          {actions.map((action) => <Button key={action.label} label={action.label} variant="secondary" onPress={action.onPress} />)}
        </View>
      ) : null}
      <View style={styles.controls}>
        {states.map((state) => (
          <Button
            key={state.value}
            label={state.label}
            variant={status === state.value ? 'primary' : 'secondary'}
            onPress={() => model.setStatus(state.value)}
          />
        ))}
      </View>
      {status === 'loading' ? (
        <View style={styles.card}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.body}>Trạng thái đang tải minh họa. Chọn trạng thái khác để tiếp tục xem.</Text>
        </View>
      ) : status === 'error' ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.error}>Không thể tải dữ liệu mẫu của màn này.</Text>
          <Button label="Thử lại bản mẫu" onPress={() => model.setStatus('success')} />
        </View>
      ) : status === 'empty' ? (
        <View style={styles.card}>
          <Text style={styles.body}>{page.emptyMessage ?? 'Chưa có dữ liệu để hiển thị.'}</Text>
        </View>
      ) : (
        <>
          {page.notice ? <Text style={styles.notice}>{page.notice}</Text> : null}
          {page.fields?.map((field) => (
            <TextField
              key={field.id}
              label={field.label}
              value={model.draft[field.id] ?? ''}
              onChangeText={(value) => model.setField(field.id, value)}
              placeholder={field.placeholder}
              hint={field.hint}
              password={field.kind === 'pin'}
              maxLength={field.kind === 'pin' ? 6 : undefined}
              inputMode={field.kind === 'pin' || field.kind === 'amount' ? 'numeric' : undefined}
              keyboardType={field.kind === 'email' ? 'email-address' : field.kind === 'phone' ? 'phone-pad' : 'default'}
              autoCapitalize={field.kind === 'email' || field.kind === 'pin' ? 'none' : 'sentences'}
              autoCorrect={false}
            />
          ))}
          {page.rows?.length ? (
            <View style={styles.card}>
              {page.rows.map((row) => (
                <View key={row.label} style={styles.row}>
                  <Text style={styles.body}>{row.label}</Text>
                  <Text style={styles.value}>{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {page.items?.map((item) => (
            <Pressable
              key={item.id}
              style={styles.card}
              disabled={!onItemPress}
              accessibilityRole={onItemPress ? 'button' : undefined}
              onPress={() => onItemPress?.(item.id)}
            >
              <Text style={styles.value}>{item.title}</Text>
              <Text style={styles.body}>{item.detail}</Text>
              {item.amount ? <Text style={styles.value}>{item.amount}</Text> : null}
            </Pressable>
          ))}
          {page.action ? (
            <>
              <Button label={page.action} disabled />
              <Text style={styles.body}>Thao tác này sẽ được nối nghiệp vụ sau khi hoàn thiện giao diện.</Text>
            </>
          ) : null}
          {onNext ? (
            <Button label={nextLabel ?? 'Xem bước tiếp theo (mẫu)'} variant="secondary" onPress={onNext} />
          ) : null}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  title: { ...typography.screenTitle, color: colors.text },
  body: { ...typography.label, color: colors.textMuted },
  value: { ...typography.body, color: colors.text, flexShrink: 1 },
  error: { ...typography.body, color: colors.error },
  notice: { ...typography.label, color: colors.warning },
  banner: { backgroundColor: colors.primarySoft, padding: spacing.lg, borderRadius: radii.card, gap: spacing.sm },
  bannerTitle: { ...typography.label, color: colors.primary },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radii.card, gap: spacing.md },
  row: { gap: spacing.xs },
})

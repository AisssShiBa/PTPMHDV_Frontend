import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { FeatureScaffoldModel, ScaffoldStatus } from '../lib/featureScaffold'
import type { PreviewChoice } from '../lib/previewTypes'
import { Button } from './Button'
import { colors, radii, spacing, typography } from '../theme/tokens'

export type InspectorGroup = { field: string; label: string; options: readonly PreviewChoice[] }
const states: readonly { value: ScaffoldStatus; label: string }[] = [{ value: 'success', label: 'Có dữ liệu' }, { value: 'loading', label: 'Đang tải' }, { value: 'empty', label: 'Rỗng' }, { value: 'error', label: 'Lỗi' }]

export function PreviewInspector({ visible, onClose, model, groups = [], actions = [] }: { visible: boolean; onClose: () => void; model: FeatureScaffoldModel; groups?: readonly InspectorGroup[]; actions?: readonly { label: string; onPress: () => void }[] }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}><View style={styles.panel}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Công cụ kiểm tra giao diện</Text>
          <Text style={styles.caption}>Bảng riêng cho bản mẫu. Không nằm trong bố cục sản phẩm.</Text>
          <View style={styles.choices}>{states.map((state) => <Button key={state.value} label={state.label} variant={model.status === state.value ? 'primary' : 'secondary'} onPress={() => model.setStatus(state.value)} />)}</View>
          {groups.map((group) => <View key={group.field} style={styles.group}><Text style={styles.label}>{group.label}</Text><View style={styles.choices}>{group.options.map((item) => <Button key={item.value} label={item.label} variant={model.draft[group.field] === item.value ? 'primary' : 'secondary'} onPress={() => model.setField(group.field, item.value)} />)}</View></View>)}
          {actions.map((action) => <Button key={action.label} label={action.label} variant="secondary" onPress={() => { onClose(); action.onPress() }} />)}
          <Button label="Đóng công cụ" onPress={onClose} />
        </ScrollView>
      </View></View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  panel: { maxHeight: '85%', backgroundColor: colors.surface, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet },
  content: { padding: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.lg },
  title: { ...typography.screenTitle, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  group: { gap: spacing.sm },
  label: { ...typography.sectionTitle, color: colors.text },
})

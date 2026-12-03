import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { colors, radii, sizes, spacing, typography } from '../theme/tokens'

export type ButtonProps = Pick<
  PressableProps,
  'onPress' | 'accessibilityLabel' | 'accessibilityHint' | 'testID'
> & {
  label: string
  variant?: 'primary' | 'secondary'
  disabled?: boolean
  loading?: boolean
  loadingLabel?: string
  leftIcon?: ReactNode
  style?: StyleProp<ViewStyle>
}

export function Button({
  label,
  variant = 'primary',
  disabled = false,
  loading = false,
  loadingLabel = 'Đang xử lý…',
  leftIcon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const blocked = disabled || loading
  const foreground = blocked
    ? colors.disabledText
    : variant === 'primary'
      ? colors.primaryForeground
      : colors.primary

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={blocked ? undefined : onPress}
      testID={testID}
      style={({ pressed }) => [
        style,
        styles.base,
        styles[variant],
        pressed && !blocked && styles[`${variant}Pressed`],
        blocked && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          accessible={false}
          color={foreground}
          size="small"
        />
      ) : (
        leftIcon ?? null
      )}
      <Text style={[styles.label, { color: foreground }]}>
        {loading ? loadingLabel : label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: radii.control,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    minHeight: sizes.buttonMinHeight,
    minWidth: sizes.minimumTouchTarget,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  primary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  secondaryPressed: {
    backgroundColor: colors.primarySoft,
  },
  disabled: {
    backgroundColor: colors.disabled,
    borderColor: colors.disabled,
  },
  label: {
    ...typography.button,
    flexShrink: 1,
    textAlign: 'center',
  },
})

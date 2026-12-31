import { useState, type ComponentPropsWithRef } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { Eye, EyeOff } from 'lucide-react-native'
import { colors, radii, sizes, spacing, typography } from '../theme/tokens'

export type TextFieldProps = Omit<
  TextInputProps,
  'secureTextEntry' | 'accessibilityState' | 'style'
> & {
  label: string
  hint?: string
  error?: string
  disabled?: boolean
  password?: boolean
  style?: StyleProp<TextStyle>
  containerStyle?: StyleProp<ViewStyle>
  ref?: ComponentPropsWithRef<typeof TextInput>['ref']
}

export function TextField({
  label,
  hint,
  error,
  disabled = false,
  password = false,
  editable = true,
  multiline = false,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  autoCapitalize,
  autoCorrect,
  spellCheck,
  keyboardType,
  style,
  containerStyle,
  ref,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const blocked = disabled || !editable
  const isMultiline = multiline && !password
  const supportingText = error || hint
  const spokenHint = [accessibilityHint, supportingText].filter(Boolean).join('. ')

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, !!error && styles.errorText, blocked && styles.disabledText]}>{label}</Text>
      <View
        style={[
          styles.control,
          focused && !blocked && styles.focused,
          !!error && styles.invalid,
          blocked && styles.disabled,
        ]}
      >
        <TextInput
          {...inputProps}
          ref={ref}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={spokenHint || undefined}
          accessibilityState={{ disabled: blocked }}
          autoCapitalize={password ? 'none' : autoCapitalize}
          autoCorrect={password ? false : autoCorrect}
          spellCheck={password ? false : spellCheck}
          keyboardType={password ? 'default' : keyboardType}
          editable={!blocked}
          multiline={isMultiline}
          secureTextEntry={password && !passwordVisible}
          selectionColor={colors.primary}
          placeholderTextColor={colors.textMuted}
          onFocus={(event) => {
            setFocused(true)
            onFocus?.(event)
          }}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          style={[
            styles.input,
            isMultiline && styles.multiline,
            style,
            blocked && styles.disabledText,
          ]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${passwordVisible ? 'Ẩn' : 'Hiện'} mật khẩu: ${label}`}
            accessibilityState={{ disabled: blocked }}
            disabled={blocked}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={({ pressed }) => [
              styles.visibilityButton,
              pressed && !blocked && styles.visibilityPressed,
            ]}
          >
            {passwordVisible ? <EyeOff size={20} color={colors.textMuted} strokeWidth={1.7} /> : <Eye size={20} color={colors.textMuted} strokeWidth={1.7} />}
          </Pressable>
        ) : null}
      </View>
      {supportingText ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.supportingText, !!error && styles.errorText]}
        >
          {supportingText}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  control: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.inputBorder,
    borderRadius: radii.control,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: sizes.inputMinHeight,
    paddingHorizontal: spacing.md,
  },
  focused: {
    borderColor: colors.primary,
  },
  invalid: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.error,
  },
  disabled: {
    backgroundColor: colors.disabled,
    borderColor: colors.border,
  },
  input: {
    ...typography.body,
    fontSize: 16,
    color: colors.text,
    flex: 1,
    minWidth: 0,
    minHeight: sizes.inputMinHeight,
    paddingVertical: spacing.md,
  },
  multiline: {
    minHeight: sizes.inputMinHeight * 2,
    textAlignVertical: 'top',
  },
  visibilityButton: {
    alignItems: 'center',
    borderRadius: radii.small,
    justifyContent: 'center',
    minHeight: sizes.minimumTouchTarget,
    minWidth: sizes.minimumTouchTarget,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  visibilityPressed: {
    backgroundColor: colors.primarySoft,
  },
  visibilityText: {
    ...typography.label,
    color: colors.primary,
  },
  supportingText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  errorText: {
    color: colors.error,
  },
  disabledText: {
    color: colors.disabledText,
  },
})

import { createContext, useContext, type ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
  type StatusBarStyle,
} from 'react-native'
import { SafeAreaView, type Edge } from 'react-native-safe-area-context'
import { colors, sizes, spacing } from '../theme/tokens'

const ScreenEdgesContext = createContext<readonly Edge[]>(['top', 'right', 'bottom', 'left'])

// Navigator headers/tab bars already consume their own safe-area edges.
export function ScreenChrome({ edges, children }: { edges: readonly Edge[]; children: ReactNode }) {
  return <ScreenEdgesContext.Provider value={edges}>{children}</ScreenEdgesContext.Provider>
}

export type ScreenProps = {
  statusBarStyle?: StatusBarStyle
  header?: ReactNode
  footer?: ReactNode
  children: ReactNode
  scrollable?: boolean
  padded?: boolean
  avoidKeyboard?: boolean
  keyboardVerticalOffset?: number
  edges?: readonly Edge[]
  style?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  testID?: string
}

export function Screen({
  statusBarStyle = 'dark-content',
  header,
  footer,
  children,
  scrollable = true,
  padded = true,
  avoidKeyboard = true,
  keyboardVerticalOffset = 0,
  edges,
  style,
  contentContainerStyle,
  testID,
}: ScreenProps) {
  const inheritedEdges = useContext(ScreenEdgesContext)
  const contentStyles = [
    styles.content,
    padded && styles.padded,
    contentContainerStyle,
  ]

  return (
    <SafeAreaView edges={edges ?? inheritedEdges} style={[styles.root, style]} testID={testID}>
      <StatusBar barStyle={statusBarStyle} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        enabled={avoidKeyboard}
        keyboardVerticalOffset={keyboardVerticalOffset}
        style={styles.fill}
      >
        {header}
        {scrollable ? (
          <ScrollView
            style={styles.fill}
            contentContainerStyle={contentStyles}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustKeyboardInsets={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.fill, contentStyles]}>{children}</View>
        )}
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.background,
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.lg,
  },
  padded: {
    paddingHorizontal: sizes.pagePadding,
    paddingVertical: spacing.md,
  },
})

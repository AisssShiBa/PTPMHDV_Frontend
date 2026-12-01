 import type { TextStyle } from 'react-native'

export const colors = {
  primary: '#00685B',
  primaryPressed: '#0C5A4F',
  primaryForeground: '#FFFFFF',
  primaryContainer: '#008373',
  accent: '#0F9D8A',
  primarySoft: '#E6F6F4',
  background: '#F5FAFF',
  surface: '#FFFFFF',
  text: '#0B2B3A',
  textMuted: '#5A6E7C',
  border: '#E2E8F0',
  inputBorder: '#CBD5E1',
  camera: '#071019',
  shadow: 'rgba(11, 43, 58, 0.06)',
  incoming: '#15803D',
  outgoing: '#334155',
  success: '#15803D',
  successBackground: '#E7F9F0',
  warning: '#92400E',
  warningBackground: '#FEF7E7',
  error: '#B91C1C',
  errorBackground: '#FEECEB',
  disabled: '#E2E8F0',
  disabledText: '#5A6E7C',
  overlay: 'rgba(11, 43, 58, 0.48)',
} as const

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

export const radii = {
  small: 8,
  control: 12,
  card: 16,
  sheet: 24,
  pill: 999,
} as const

// Be Vietnam Pro is loaded before rendering application screens.
export const typography = {
  caption: { fontFamily: 'BeVietnamPro', fontSize: 11, lineHeight: 16, fontWeight: '400' },
  label: { fontFamily: 'BeVietnamPro-Medium', fontSize: 13, lineHeight: 20, fontWeight: '500' },
  body: { fontFamily: 'BeVietnamPro', fontSize: 14, lineHeight: 22, fontWeight: '400' },
  button: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  sectionTitle: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 15, lineHeight: 22, fontWeight: '600' },
  screenTitle: { fontFamily: 'BeVietnamPro-Bold', fontSize: 20, lineHeight: 28, fontWeight: '700' },
  amount: {
    fontSize: 28,
    fontFamily: 'BeVietnamPro-Bold',
    lineHeight: 36,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  balance: {
    fontSize: 36,
    fontFamily: 'BeVietnamPro-Bold',
    lineHeight: 44,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
} as const satisfies Record<string, TextStyle>

export const sizes = {
  minimumTouchTarget: 48,
  buttonMinHeight: 48,
  inputMinHeight: 52,
  transactionRowMinHeight: 64,
  pagePadding: 16,
} as const

export type PreviewChoice = { value: string; label: string; detail?: string }
export type PreviewVariant = PreviewChoice & {
  title: string
  message: string
  tone: 'success' | 'warning' | 'error' | 'neutral'
  amount?: string
}

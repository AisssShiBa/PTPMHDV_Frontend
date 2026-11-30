import { useState } from 'react'

export type ScaffoldStatus = 'success' | 'loading' | 'empty' | 'error'
export type ScaffoldNavigation = {
  onBack?: () => void
  backLabel?: string
  onExit?: () => void
  actions?: readonly { label: string; onPress: () => void }[]
  onNext?: () => void
  nextLabel?: string
  onItemPress?: (id: string) => void
}
export type ScaffoldField = {
  id: string
  label: string
  placeholder?: string
  kind?: 'text' | 'email' | 'phone' | 'amount' | 'pin'
  hint?: string
}
export type ScaffoldPage = {
  title: string
  description: string
  rows?: readonly { label: string; value: string }[]
  fields?: readonly ScaffoldField[]
  items?: readonly { id: string; title: string; detail: string; amount?: string }[]
  notice?: string
  action?: string
  emptyMessage?: string
}

export function useFeatureScaffold<TView extends string>(
  pages: Readonly<Record<TView, ScaffoldPage>>,
  view: TView,
) {
  const [status, setStatus] = useState<ScaffoldStatus>('success')
  const [draft, setDraft] = useState<Record<string, string>>({})
  // TODO(api): replace fixture data in the owning feature hook, never after API failure.
  return {
    source: 'fixture' as const,
    page: pages[view],
    status,
    setStatus,
    draft,
    setField: (id: string, value: string) => setDraft((current) => ({ ...current, [id]: value })),
  }
}

export type FeatureScaffoldModel = ReturnType<typeof useFeatureScaffold>

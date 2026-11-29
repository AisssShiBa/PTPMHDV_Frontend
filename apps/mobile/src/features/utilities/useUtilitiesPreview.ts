import { useFeatureScaffold } from '../../lib/featureScaffold'
import { billResultRows, billResults, utilitiesPages, utilitiesUi } from './fixtures'
import type { UtilitiesView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function useUtilitiesPreview(view: UtilitiesView, origin?: 'telco' | 'bill') {
  const model = useFeatureScaffold(utilitiesPages, view)
  return {
    ...model,
    page: origin === 'bill' && view === 'result' ? { ...model.page, rows: billResultRows } : model.page,
    ui: { ...utilitiesUi, results: origin === 'bill' ? billResults : utilitiesUi.results },
  }
}

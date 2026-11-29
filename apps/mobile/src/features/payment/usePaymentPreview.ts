import { useFeatureScaffold } from '../../lib/featureScaffold'
import { merchantResults, paymentPages, paymentUi } from './fixtures'
import type { PaymentView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function usePaymentPreview(view: PaymentView, origin?: 'merchant') {
  const model = useFeatureScaffold(paymentPages, view)
  return {
    ...model,
    page: view === 'result' ? { ...model.page, rows: origin === 'merchant' ? paymentUi.merchantRows : paymentUi.receiptRows } : model.page,
    ui: { ...paymentUi, results: origin === 'merchant' ? merchantResults : paymentUi.results },
  }
}

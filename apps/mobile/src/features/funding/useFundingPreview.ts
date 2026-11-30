import { useFeatureScaffold } from '../../lib/featureScaffold'
import { Alert } from 'react-native'
import { fundingPages, fundingUi } from './fixtures'
import type { FundingView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function useFundingPreview(view: FundingView) {
  const model = useFeatureScaffold(fundingPages, view)
  return {
    ...model, ui: fundingUi,
    page: view === 'topup-result' ? { ...model.page, rows: fundingUi.topupReceipt } : model.page,
    // TODO(api): replace this UI-only callback with the owning feature's status query.
    onCheckStatus: () => Alert.alert('Bản mô phỏng', 'Chức năng tra cứu giao dịch thật chưa được kết nối.'),
  }
}

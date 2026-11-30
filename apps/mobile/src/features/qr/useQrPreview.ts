import { useFeatureScaffold } from '../../lib/featureScaffold'
import { qrPages, qrUi } from './fixtures'
import type { QrView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function useQrPreview(view: QrView) {
  return { ...useFeatureScaffold(qrPages, view), ui: qrUi }
}

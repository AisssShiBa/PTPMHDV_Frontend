import { useFeatureScaffold } from '../../lib/featureScaffold'
import { pinOriginRows, pinPages, pinUi } from './pin.fixtures'
import type { PinOrigin, PinView } from './pin.types'

// TODO(api): connect status/setup/change/verify only after authenticated navigation is ready.
export function usePinPreview(view: PinView, origin: PinOrigin = 'payment') {
  const model = useFeatureScaffold(pinPages, view)
  return { ...model, ui: pinUi, page: view === 'verify' ? { ...model.page, rows: pinOriginRows[origin] } : model.page }
}

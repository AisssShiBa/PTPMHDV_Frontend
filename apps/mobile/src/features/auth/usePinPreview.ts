import { useFeatureScaffold } from '../../lib/featureScaffold'
import { pinOriginRows, pinPages, pinUi } from './pin.fixtures'
import type { PinOrigin, PinView } from './pin.types'

// The preview is used only to demonstrate the layout.
export function usePinPreview(view: PinView, origin: PinOrigin = 'payment') {
  const model = useFeatureScaffold(pinPages, view)
  return { ...model, ui: pinUi, page: view === 'verify' ? { ...model.page, rows: pinOriginRows[origin] } : model.page }
}

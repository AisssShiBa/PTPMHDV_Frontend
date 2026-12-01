import { useFeatureScaffold } from '../../lib/featureScaffold'
import { profilePages, profileUi } from './fixtures'
import type { ProfileView } from './types'

// TODO(api): map the verified backend response to the same screen model.
export function useProfilePreview(view: ProfileView) {
  return { ...useFeatureScaffold(profilePages, view), ui: profileUi }
}

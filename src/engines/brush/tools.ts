import { filtering } from '../local/model'
import { isRetouch } from '../retouch/model'

// Direct painting tools share a pointer controller. Patch and selection have independent drafts.
export function usesBrush(tool: string) {
  return (
    tool === 'brush' ||
    tool === 'stamp' ||
    tool === 'healing' ||
    tool === 'spotHealing' ||
    filtering(tool) ||
    isRetouch(tool)
  )
}
export const brushOverlay = (tool: string) => usesBrush(tool) || tool === 'eyedropper'

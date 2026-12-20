import type { TextKey } from '../i18n'

const categories = {
  panelCrash: 'Application',
  canvasError: 'Rendering',
  invalidProject: 'Document',
  integrityError: 'Document',
  unsupportedVersion: 'Document',
  saveError: 'Document',
  layerError: 'Layer',
  protectedLayer: 'Layer',
  sameParent: 'Layer',
  mergeUnsafe: 'Layer',
  historyError: 'History',
  badTransform: 'Transform',
  lockedTransform: 'Transform',
  badCrop: 'Crop',
  emptyTrim: 'Crop',
  noPixels: 'Crop',
  invalidSize: 'Document',
  openError: 'Import',
  decodeError: 'Import',
  unsafeSvg: 'Import',
  exportError: 'Export',
  quotaError: 'Storage',
  storageError: 'Storage',
  failedAuto: 'Storage',
  tooLarge: 'Memory',
  workerError: 'Worker',
  unsupportedFeature: 'Compatibility',
  unsupported: 'Compatibility',
  clipError: 'Compatibility',
  fullscreenError: 'Compatibility',
} as const satisfies Partial<Record<TextKey, string>>
function describeFault(key: TextKey, module: string, error?: unknown) {
  const category = Object.hasOwn(categories, key)
    ? categories[key as keyof typeof categories]
    : 'Application'
  const action: TextKey =
    category === 'Storage'
      ? 'saveAs'
      : key === 'panelCrash'
        ? 'retryPanel'
        : category === 'Rendering'
          ? 'rebuildCache'
          : 'checkInput'
  const event = {
    code: 'BC-' + key,
    category,
    key,
    action,
    module,
    time: Date.now(),
    recoverable: !['integrityError', 'unsupportedVersion', 'unsafeSvg', 'invalidProject'].includes(
      key,
    ),
    details:
      error instanceof DOMException
        ? ([
            'QuotaExceededError',
            'AbortError',
            'NotAllowedError',
            'SecurityError',
            'UnknownError',
          ].find((n) => n === error.name) ?? 'DOMException')
        : error instanceof RangeError
          ? 'RangeError'
          : error instanceof TypeError
            ? 'TypeError'
            : 'Error',
  }
  return event
}
export function recordFault(...args: Parameters<typeof describeFault>) {
  const event = describeFault(...args)
  log.unshift(event)
  log.length = Math.min(log.length, 40)
  return event
}
const log: ReturnType<typeof describeFault>[] = []
export const recentFaults = () => log.slice()

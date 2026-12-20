import { rasters } from '../engines/file/registry'
import { check, defaultName, validName } from '../engines/file/project/limits'
import type { Tab } from '../stores/workspace'

interface Pickers {
  showOpenFilePicker?: (options: {
    multiple: boolean
    types: typeof types
  }) => Promise<FileSystemFileHandle[]>
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: typeof types
  }) => Promise<FileSystemFileHandle>
}
const types: { description: string; accept: Record<string, string[]> }[] = [
  { description: 'BARA CANVAS', accept: { 'application/octet-stream': ['.bcanvas'] } },
]
const pickers = () => window as Window & Pickers
export const nativeSave = () => typeof pickers().showSaveFilePicker === 'function'
export function pickFiles() {
  return pickers().showOpenFilePicker?.({
    multiple: true,
    types: [
      ...types,
      {
        description: rasters.map((r) => r.name).join(' · '),
        accept: Object.fromEntries(rasters.map((r) => [r.mime, r.extensions.map((s) => '.' + s)])),
      },
    ],
  })
}
export type Target = { name: string; handle?: FileSystemFileHandle }
export async function chooseTarget(
  tab: Tab,
  as: boolean,
  fallback: (name: string) => Promise<string | null>,
): Promise<Target | null> {
  if (!as && tab.handle) {
    const linked = tab.handle as FileSystemFileHandle & {
      requestPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>
    }
    if (linked.requestPermission)
      check((await linked.requestPermission({ mode: 'readwrite' })) === 'granted', 'saveError')
    return { handle: linked, name: linked.name }
  }
  const suggestedName = tab.fileName ?? defaultName(tab.doc.name)
  if (nativeSave()) {
    try {
      const handle = await pickers().showSaveFilePicker!({ suggestedName, types })
      check(validName(handle.name), 'invalidName')
      return { handle, name: handle.name }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
    }
  }
  const name = await fallback(suggestedName)
  if (!name) return null
  check(validName(name), 'invalidName')
  return { name }
}
export async function writeFile(handle: FileSystemFileHandle, file: Blob) {
  const stream = await handle.createWritable()
  try {
    await stream.write(file)
    await stream.close()
  } catch (e) {
    await stream.abort().catch(() => {})
    throw e
  }
}
export function downloadProject(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  try {
    const a = document.createElement('a')
    a.download = name
    a.href = url
    a.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}
export function cancelled(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

import { downloadProject, writeFile } from './files'
import { registry, defaults, type Output } from '../engines/file/registry'
import { check } from '../engines/file/project/limits'
import { Names, stem } from '../engines/file/names'
import { preferences } from '../engines/file/settings'
import { isolate, output, scopeDefaults } from '../engines/file/output'
import { current, useWorkspace } from '../stores/workspace'
import { openSources, receipt, notice, errorMessage, useOperation } from './lifecycle'
import { messages } from '../i18n'
import { resources } from './resources'

interface Picker {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<FileSystemFileHandle>
  showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>
}
const picker = window as Window & Picker
export const supportsFolder = () => !!picker.showDirectoryPicker
export async function saveExport(blob: Blob, name: string, f: Output) {
  const { name: description, extensions, mime } = registry[f]
  const handle = await picker.showSaveFilePicker!({
    suggestedName: name,
    types: [{ description, accept: { [mime]: extensions.map((x) => '.' + x) } }],
  })
  check(
    extensions.some((ext) => handle.name.toLowerCase().endsWith('.' + ext)),
    'invalidName',
  )
  await writeFile(handle, blob)
}
export type ResultFile = { blob: Blob; name: string }
export async function writeFolder(
  entries: ResultFile[],
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const base = await picker.showDirectoryPicker!({ mode: 'readwrite' })
  for (const [i, file] of entries.entries()) {
    signal.throwIfAborted()
    const parts = file.name.split('/')
    check(
      parts.every((k) => k && k !== '.' && k !== '..' && !/[\\:]/.test(k)),
      'invalidName',
    )
    let folder = base
    for (const k of parts.slice(0, -1))
      folder = await folder.getDirectoryHandle(k, { create: true })
    const name = parts.at(-1)!
    // Never replace existing files. Try numbered siblings instead.
    for (let j = 0; j <= 1000; j++) {
      const candidate = j
        ? stem(name) + '_' + String(j).padStart(3, '0') + name.slice(name.lastIndexOf('.'))
        : name
      signal.throwIfAborted()
      try {
        await folder.getFileHandle(candidate)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error
        const target = await folder.getFileHandle(candidate, { create: true })
        check((await target.getFile()).size === 0, 'saveError')
        await writeFile(target, file.blob)
        break
      }
      check(j < 1000, 'saveError')
    }
    progress(i + 1)
  }
}
export async function direct(mode: 'quick' | 'merged' | 'selected') {
  const tab = current(useWorkspace.getState())
  if (!tab || useOperation.getState().busy) return
  const { doc } = tab,
    t = messages(),
    release = resources.pin(doc)
  const c = new AbortController()
  useOperation.setState({
    busy: true,
    progress: { stage: 'preview', name: doc.name, abort: () => c.abort() },
  })
  try {
    const { quick, prefix, suffix } = preferences()
    const source =
      mode === 'selected' ? await isolate(doc, tab.selected, scopeDefaults, c.signal) : doc
    const o = mode === 'quick' ? quick : defaults('png', doc.resolution)
    const { blob } = await output(source, o, c.signal)
    c.signal.throwIfAborted()
    if (mode === 'quick') {
      const name = new Names().next(prefix + stem(doc.name) + suffix, o.format)
      downloadProject(blob, name)
      receipt(t.requestSent + ' · ' + name)
    } else await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  } catch (e) {
    if (!c.signal.aborted) notice(mode === 'quick' ? errorMessage(e, 'exportError') : t.clipError)
  } finally {
    release()
    useOperation.setState({ busy: false, progress: undefined })
  }
}
export async function pasteImage(newDocument = false) {
  try {
    const items = await navigator.clipboard.read()
    for (const entry of items) {
      const type = entry.types.find((v) => ['image/png', 'image/jpeg', 'image/webp'].includes(v))
      if (type) {
        const blob = await entry.getType(type)
        return await openSources(
          [new File([blob], 'Clipboard.' + type.slice(6), { type })],
          !newDocument && !!current(useWorkspace.getState()),
        )
      }
    }
  } catch {
    notice(messages().clipError)
    return
  }
  notice(messages().clipError)
}

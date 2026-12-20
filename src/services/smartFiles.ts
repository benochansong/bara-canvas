import { zipSync, strToU8 } from 'fflate'
import { type Tab } from '../stores/workspace'
import { type Asset, uniqueAssets } from '../engines/smart/model'
import { inspectLink, statusOf, attach } from '../engines/smart/links'
import { deserialize, serialize } from '../engines/file/project/io'
import { check, defaultName, MAX_ARCHIVE } from '../engines/file/project/limits'
import { releaseDoc } from '../engines/file/importer'
import { accept, defaults } from '../engines/file/registry'
import { output } from '../engines/file/output'
import { downloadProject, pickFiles, nativeSave, chooseTarget, writeFile } from './files'
import { live, metadata } from './smart'
export type Source = { file: File; handle?: FileSystemFileHandle }
export async function selectSource(linked: boolean): Promise<Source | undefined> {
  if (linked) {
    const [handle] = (await pickFiles()) ?? []
    if (handle) return { file: await handle.getFile(), handle }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept + ',.bcanvas'
    input.oncancel = () => resolve(undefined)
    input.onchange = () => resolve(input.files?.[0] ? { file: input.files[0] } : undefined)
    input.click()
  })
}
export async function fromClipboard() {
  for (const item of await navigator.clipboard.read()) {
    const mime = item.types.find((k) => k.startsWith('image/'))
    if (mime)
      return new File([await item.getType(mime)], 'Clipboard.' + mime.split('/')[1], { type: mime })
  }
  throw Error('noPixels')
}
export async function linkExport(tab: Tab, a: Asset) {
  const name = defaultName(a.name)
  if (!nativeSave()) {
    downloadProject(a.content, name)
    return
  }
  const target = await chooseTarget({ ...tab, fileName: name }, true, async () => null)
  if (!target?.handle) return
  live(tab)
  await writeFile(target.handle, a.content)
  const file = await target.handle.getFile()
  check(file.size === a.content.size, 'saveError')
  const next: Asset = {
    ...a,
    revision: a.revision + 1,
    kind: 'linked',
    filename: file.name,
    modified: file.lastModified,
    format: 'BCANVAS',
    source: a.content,
    original: true,
    bytes: file.size,
    edited: false,
    updated: Date.now(),
  }
  metadata(tab, a, next, 'smartLink')
  await attach(next, target.handle)
}
export const formats = ['smartOriginal', 'bcanvas', 'png', 'jpeg', 'webp'] as const
export async function exportAsset(a: Asset, format: (typeof formats)[number], signal: AbortSignal) {
  const name = defaultName(a.name)
  if (format === 'smartOriginal' && a.source) return downloadProject(a.source, a.filename)
  if (format === 'bcanvas' || format === 'smartOriginal') return downloadProject(a.content, name)
  const { doc } = await deserialize(a.content, signal)
  try {
    const { blob } = await output(doc, defaults(format, doc.resolution), signal)
    downloadProject(blob, name.replace(/bcanvas$/, format))
  } finally {
    releaseDoc(doc)
  }
}
export const packageKeys = [
  'smartInclude',
  'smartEmbedAll',
  'smartPreviewFile',
  'smartReport',
  'smartSources',
] as const
export type PackageKey = (typeof packageKeys)[number]
export async function packageProject(tab: Tab, options: PackageKey[], signal: AbortSignal) {
  const entries: Record<string, Uint8Array> = {},
    assets = uniqueAssets(tab.doc.layers),
    report = []
  let total = 0
  const add = async (key: string, b: Blob) => {
    signal.throwIfAborted()
    total += b.size
    check(total < MAX_ARCHIVE, 'tooLarge')
    entries[key] = new Uint8Array(await b.arrayBuffer())
  }
  const embed = options.includes('smartEmbedAll')
  for (const a of assets) {
    const linked = a.kind === 'linked'
    if (linked) await inspectLink(a)
    const status = linked ? statusOf(a) : 'EMBEDDED'
    const ext = /^[a-z0-9]{1,10}$/i.test(a.format) ? a.format.toLowerCase() : 'bin'
    const included =
      !!a.source &&
      ((linked && options.includes('smartInclude')) || options.includes('smartSources'))
    if (included) await add((linked ? 'links/' : 'sources/') + a.id + '.' + ext, a.source!)
    report.push({
      id: a.id,
      name: a.name,
      filename: a.filename,
      revision: a.revision,
      status,
      included,
      children: a.children,
    })
  }
  const layers = tab.doc.layers.map((l) =>
    l.smart && embed
      ? { ...l, smart: { ...l.smart, asset: { ...l.smart.asset, kind: 'embedded' as const } } }
      : l,
  )
  const { file, preview } = await serialize({ ...tab.doc, layers }, tab.view, signal)
  await add(defaultName(tab.doc.name), file)
  if (options.includes('smartPreviewFile')) await add('preview.png', preview)
  if (options.includes('smartReport'))
    entries['resources.json'] = strToU8(JSON.stringify(report, null, 2))
  const warnings = report.filter((r) => !['EMBEDDED', 'AVAILABLE'].includes(r.status))
  return {
    warnings,
    blob: new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type: 'application/zip' }),
  }
}

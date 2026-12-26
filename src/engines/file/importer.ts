import { library as chroma } from '../../stores/chroma'
import { surface, toBlob } from './surface'
import { create } from 'zustand'
import { createDocument, estimatedMiB, type RasterDocument } from '../../core/document/model'
import { LayerTree } from '../../core/layer/tree'
import { resources, imageIds } from '../../services/resources'
import { messages } from '../../i18n'
import { decode, inspect, readLayers } from './pipeline'
import { render } from './output'
import { firstPage, registry, type Header } from './registry'
import type { Size } from '../../core/types/geometry'
import { check } from './project/limits'
import { vector } from './svg'
import { reframe } from '../image/geometry'
import { mul, scale, translate } from '../transform/matrix'
import type { PsdData } from './psd'

export type Placement = {
  mode: 'originalSize' | 'fitInside' | 'fillImage'
  anchor: 'centerItem' | 'topLeft' | 'customPosition'
  x: number
  y: number
}
export const defaultPlace: Placement = { mode: 'originalSize', anchor: 'centerItem', x: 0, y: 0 }
export type Choice = Size & {
  page: number
  ppi: number
  matte?: string
  kind: 'editable' | 'reference' | 'both'
  placement: Placement
}
export type ImportRequest = {
  file: File
  h: Header
  insert: boolean
  preview?: Blob
  report?: {
    groups: number
    count: number
    warnings: string[]
    difference?: number
    reference: boolean
    editable: boolean
  }
  finish: (choice?: Choice) => void
}
export const useImport = create<{ request?: ImportRequest }>(() => ({}))
function ask(request: Omit<ImportRequest, 'finish'>, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<Choice>((resolve, reject) => {
    function cancel() {
      finish()
    }
    function finish(choice?: Choice) {
      signal.removeEventListener('abort', cancel)
      useImport.setState({ request: undefined })
      if (choice) resolve(choice)
      else reject(new DOMException('Cancel', 'AbortError'))
    }
    signal.addEventListener('abort', cancel, { once: true })
    useImport.setState({ request: { ...request, finish } })
  })
}
export function place(opened: RasterDocument, target: Size, p: Placement) {
  const k =
    p.mode === 'originalSize'
      ? 1
      : (p.mode === 'fitInside' ? Math.min : Math.max)(
          target.width / opened.width,
          target.height / opened.height,
        )
  const x =
    p.anchor === 'centerItem'
      ? Math.floor((target.width - k * opened.width) / 2)
      : p.anchor === 'topLeft'
        ? 0
        : p.x
  const y =
    p.anchor === 'centerItem'
      ? Math.floor((target.height - k * opened.height) / 2)
      : p.anchor === 'topLeft'
        ? 0
        : p.y
  return reframe(opened, target, mul(translate(x, y), scale(k, k))).layers.filter(
    (l) => l.type !== 'background',
  )
}
export function releaseDoc(doc: RasterDocument) {
  for (const id of imageIds(doc)) resources.release(id)
}
async function thumbnail(image: ImageBitmap) {
  const k = Math.min(256 / image.width, 154 / image.height, 1)
  const c = surface(
    Math.max(1, Math.round(k * image.width)),
    Math.max(1, Math.round(k * image.height)),
  )
  c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
  return toBlob(c)
}
function difference(doc: RasterDocument, reference: ImageData) {
  const ctx = render(doc)
  try {
    const data = ctx.getImageData(0, 0, doc.width, doc.height).data,
      b = reference.data
    let changed = 0
    for (let i = 0; i < data.length; i += 4) {
      const a1 = data[i + 3]!,
        a2 = b[i + 3]!
      if (
        Math.abs(a1 - a2) > 2 ||
        Math.abs(data[i]! * a1 - b[i]! * a2) > 765 ||
        Math.abs(data[i + 1]! * a1 - b[i + 1]! * a2) > 765 ||
        Math.abs(data[i + 2]! * a1 - b[i + 2]! * a2) > 765
      )
        changed++
    }
    return (100 * changed) / (doc.width * doc.height)
  } finally {
    ctx.canvas.width = 0
  }
}
export async function importImage(
  file: File,
  signal: AbortSignal,
  insert = false,
  settings = false,
  confirmLarge?: (size: Size) => boolean,
) {
  const h = await inspect(file, signal)
  const name = file.name.trim().slice(0, 255) || 'BARA'
  const spec = { name, background: 'transparent' as const, color: '' }
  const meta = {
    ...h.metadata,
    format: registry[h.format].name,
    sourceSize: String(file.size),
    sourceMode: h.mode,
    sourceDepth: String(h.depth),
    profile: h.profile ?? '—',
    alpha: String(h.alpha),
    orientation: String(h.orientation ?? 1),
    density: [h.ppi, h.ppiY ?? h.ppi].filter(Boolean).join(' × '),
  }
  if (
    confirmLarge
      ? !confirmLarge(h)
      : estimatedMiB(h) >= 128 && !confirm(messages().memory + ' ' + estimatedMiB(h) + ' MiB')
  )
    throw new DOMException('Cancel', 'AbortError')
  const staged = new Set<string>()
  function register(bitmap: ImageBitmap) {
    const id = resources.add(bitmap)
    staged.add(id)
    return id
  }
  let bitmap: ImageBitmap | undefined, psd: PsdData | undefined
  try {
    let layered: RasterDocument | undefined, report: ImportRequest['report']
    if (h.format === 'psd') {
      psd = await readLayers(file, signal)
      const { layers, groups, composite, warnings, buffers } = psd
      if (composite) bitmap = await createImageBitmap(composite)
      if (layers.length && !warnings.includes('limit64')) {
        new LayerTree(layers)
        for (const l of layers) {
          signal.throwIfAborted()
          const data = buffers[l.id]
          if (data && l.type === 'raster') l.resourceId = register(await createImageBitmap(data))
        }
        layered = {
          ...createDocument({ ...spec, width: h.width, height: h.height }),
          layers,
          activeLayerId: layers.at(-1)!.id,
          dirty: false,
          metadata: meta,
        }
      }
      if (!layered && !bitmap) throw Error('tooLarge')
      report = {
        groups,
        count: layers.length - groups,
        warnings,
        reference: !!bitmap,
        editable: !!layered,
        difference: layered && composite ? difference(layered, composite) : undefined,
      }
    }
    let choice: Choice = {
      ...firstPage(h),
      page: 0,
      ppi: h.ppi && h.ppi > 0 && h.ppi <= 100000 ? h.ppi : 72,
      kind: 'editable',
      placement: defaultPlace,
    }
    if (
      settings ||
      (h.profile && chroma().prefs.profile === 'ask') ||
      report ||
      h.mismatch ||
      ['svg', 'ico'].includes(h.format) ||
      (h.pages?.length ?? 0) > 1 ||
      h.depth > 8 ||
      h.mode === 'CMYK' ||
      (h.frames ?? 1) > 1
    ) {
      let preview: Blob | undefined
      if (h.format === 'svg') {
        const k = Math.min(256 / h.width, 154 / h.height, 1)
        const tiny = await vector(await file.text()).raster({
          width: Math.max(1, Math.round(h.width * k)),
          height: Math.max(1, Math.round(h.height * k)),
        })
        try {
          preview = await thumbnail(tiny)
        } finally {
          tiny.close()
        }
      } else {
        if (!bitmap && !psd) bitmap = await decode(file, h, signal)
        if (bitmap) preview = await thumbnail(bitmap)
      }
      choice = await ask({ file, h, report, insert, preview }, signal)
    }
    const docs: RasterDocument[] = []
    if (layered && choice.kind !== 'reference') docs.push({ ...layered, resolution: choice.ppi })
    if (!psd || choice.kind !== 'editable') {
      if (!bitmap || choice.page !== 0) {
        bitmap?.close()
        bitmap = await decode(file, h, signal, choice.page, choice, choice.matte)
      }
      signal.throwIfAborted()
      const doc = createDocument(
        {
          ...spec,
          name: choice.kind === 'both' ? name.slice(0, 241) + ' · Composite' : name,
          width: bitmap.width,
          height: bitmap.height,
          resolution: choice.ppi,
        },
        register(bitmap),
      )
      bitmap = undefined
      doc.metadata = meta
      doc.layers[1]!.metadata = { sourcePPI: String(choice.ppi), format: meta.format }
      docs.push(doc)
    }
    signal.throwIfAborted()
    check(docs.length, 'decodeError')
    for (const d of docs) for (const id of imageIds(d)) staged.delete(id)
    return { docs, placement: choice.placement }
  } finally {
    bitmap?.close()
    for (const id of staged) resources.release(id)
  }
}

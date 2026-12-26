import { create } from 'zustand'
import type { Tab } from '../stores/workspace'
import { sample } from '../engines/magnetic/source'
import { initial } from '../engines/magnetic/settings'
import { at } from '../engines/selection/mask'
import { addAdjustments, editAdjustment } from './adjustments'
import { type Grade, gradeSchema } from '../core/chroma/grade/model'
import { type Input } from '../core/chroma/extract/runner'
import { getTab } from './selection'
import { Chains } from '../core/layer/clipping'
import { LayerTree } from '../core/layer/tree'
import { applyVector } from '../engines/vector/raster'
import { applyMask, inDocument } from '../engines/clipboard/mask'
export const useGrade = create(() => ({
  open: false,
  id: '',
  page: 0,
  buffer: undefined as Grade | undefined,
  candidate: undefined as Grade | undefined,
}))
export function openGrade(id = '', page = 0, candidate?: Grade) {
  useGrade.setState({ open: true, id, page, candidate })
}
export function closeGrade() {
  useGrade.setState({ open: false })
}
export const target = (t: Tab, id: string) =>
  t.doc.layers.find((l) => l.id === (id || t.doc.activeLayerId))
export function source(t: Tab, id: string, edge: number, kind: 'grade' | 'lut' = 'grade') {
  const d = t.doc,
    layer = target(t, id)!,
    layers = d.layers
  const edit = layer.type === 'adjustment' && layer.adjustment.kind === kind
  const stop = edit
    ? layers.indexOf(layer)
    : layers.indexOf(new Chains(new LayerTree(layers)).chain(layer).at(-1)!) + 1
  const k = Math.max(1, d.width / edge, d.height / (edge * 0.72)),
    width = Math.ceil(d.width / k),
    height = Math.ceil(d.height / k)
  const data = sample(
    {
      ...d,
      layers: layers.map((l, i) =>
        i >= stop && l.type !== 'group' ? { ...l, visible: false } : l,
      ),
    },
    { ...initial, source: 'mgAll', effects: true },
    { x: 0, y: 0, width, height },
    k,
  )
  const image = new ImageData(Uint8ClampedArray.from(data.data), width, height)
  const mask = new Uint8ClampedArray(width * height).fill(255)
  if (!edit && d.marquee?.active) {
    for (let i = 0; i < mask.length; i++)
      mask[i] = at(
        d.marquee.active,
        Math.floor((i % width) * k),
        Math.floor(Math.floor(i / width) * k),
      )
  } else if (
    edit &&
    (layer.vectorMask?.enabled || (layer.pasteMask && layer.pasteMask.enabled !== false))
  ) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    const ctx = c.getContext('2d')!
    ctx.fillRect(0, 0, width, height)
    ctx.scale(1 / k, 1 / k)
    if (layer.vectorMask?.enabled) applyVector(ctx, layer, d)
    else if (layer.pasteMask) applyMask(ctx, inDocument(layer, layer.pasteMask))
    const pixels = ctx.getImageData(0, 0, width, height).data
    for (let i = 0; i < mask.length; i++) mask[i] = pixels[4 * i + 3]!
    c.width = 0
  }
  return { image, mask, opacity: edit ? layer.opacity * layer.fillOpacity : 1, edit }
}
export function applyGrade(t: Tab, id: string, value: Grade, duplicate = false) {
  const v = gradeSchema.parse(value),
    l = target(t, id)
  if (getTab()?.doc !== t.doc) throw Error('changed')
  if (!duplicate && l?.type === 'adjustment' && l.adjustment.kind === 'grade')
    editAdjustment(t, l, v)
  else addAdjustments(t, [v])
}
export function thumbnail(input: Input) {
  try {
    const { width, height } = input.source,
      k = Math.max(1, width / 640, height / 480)
    const image = new ImageData(Math.ceil(width / k), Math.ceil(height / k))
    for (let y = 0; y < image.height; y++) {
      const row = input.read(Math.floor(y * k), 1).data
      for (let x = 0; x < image.width; x++) {
        const i = Math.floor(x * k) * 4
        image.data.set(row.subarray(i, i + 4), (y * image.width + x) * 4)
      }
    }
    return image
  } finally {
    input.dispose?.()
  }
}

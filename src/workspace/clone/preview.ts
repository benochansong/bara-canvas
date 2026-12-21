import type { Point } from '../../core/types/geometry'
import type { RGB } from '../../engines/blend/math'
import { clone, current, sourceOf } from '../../stores/clone'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { origin, screenPoint } from '../../engines/render/coordinates'
import { capture } from '../../engines/clone/source'
import { mapping } from '../../engines/clone/mapping'
import { at } from '../../engines/selection/mask'
import { profile } from '../../stores/drawing'
import { cache } from '../../engines/brush/tip'
import { shader } from '../../engines/library/shader'
import { cloneStyle, type ClonePlan } from '../../services/clone'
import type { Dab } from '../../engines/brush/dynamics'
import type { Snapshot } from '../../engines/clone/sampler'

export function thumbnail(slot: ReturnType<typeof current>, c: HTMLCanvasElement) {
  const src = sourceOf(slot),
    ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, c.width, c.height)
  if (!src) return
  const snap = capture(
    src.tab.doc,
    src.layer.id,
    slot.scope,
    useWorkspace.getState().tool === 'healing' ? 'clImage' : clone().transfer,
    4,
  )
  try {
    const sample = snap.sample('clNearest'),
      p = src.ref.point,
      rgb: RGB = [0, 0, 0]
    const im = ctx.createImageData(c.width, c.height)
    for (let j = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++) {
        const k = 4 * (j * c.width + i)
        const a = sample(p.x + i - c.width / 2, p.y + j - c.height / 2, rgb)
        im.data[k] = rgb[0] * 255
        im.data[k + 1] = rgb[1] * 255
        im.data[k + 2] = rgb[2] * 255
        im.data[k + 3] = a * 255
      }
    ctx.putImageData(im, 0, 0)
  } finally {
    snap.clear()
  }
}

export function preview(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('.cl-ghost')!,
    marker = root.querySelector<HTMLElement>('.cl-marker')!,
    info = root.querySelector<HTMLElement>('.cl-info')!
  let id = 0,
    cached: Snapshot | undefined,
    key = ''
  const hide = () => {
    canvas.hidden = true
    marker.hidden = true
    info.hidden = true
  }
  function clear() {
    cancelAnimationFrame(id)
    cached?.clear()
    cached = undefined
    hide()
  }
  function paint(t: Tab, point: Point, stroke?: Pick<ClonePlan, 'transform'>, dab?: Dab) {
    const state =
        useWorkspace.getState().tool === 'healing'
          ? { ...clone(), transfer: 'clImage' as const }
          : clone(),
      slot = current(),
      src = sourceOf(slot)
    if (!src) return
    const map = stroke?.transform ?? mapping(slot, { ...point, session: t.session })
    const { area } = useWorkspace.getState(),
      { doc, view } = t
    const v = map.point(point.x, point.y)
    if (state.cross && src.tab.session === t.session) {
      const pos = screenPoint(v, doc, area, view)
      marker.hidden = false
      marker.style.left = pos.x + 'px'
      marker.style.top = pos.y + 'px'
      marker.textContent = String(state.index + 1)
    }
    if (state.coords || state.delta) {
      const fmt = (p: Point) => +p.x.toFixed(1) + ', ' + +p.y.toFixed(1)
      info.hidden = false
      info.textContent = [
        '#' + (state.index + 1),
        state.coords ? fmt(v) : '',
        state.delta ? 'Δ ' + fmt(map.offset) : '',
      ]
        .filter(Boolean)
        .join('  ·  ')
    }
    if (!state.overlay || !state.opacity) return
    const next = [src.tab.session, src.tab.stateId, src.layer.id, slot.scope, state.transfer].join(
      '/',
    )
    if (!cached || key !== next || cached.size !== src.tab.doc) {
      cached?.clear()
      cached = capture(src.tab.doc, src.layer.id, slot.scope, state.transfer, 96)
      key = next
    }
    const read = map.sampler(cached.sample(state.quality))
    const settings = profile('brush'),
      style = cloneStyle(),
      size = dab?.size ?? settings.size
    const stamp = { ...settings, ...dab, ...point, size, pressure: dab?.pressure ?? 1 }
    const tip = cache.get(stamp, size),
      fx = style
        ? shader(style, stamp, style.brush.previewSeed, { hex: '#ffffff', alpha: 100 }, stamp)
        : undefined
    const edge = state.clipped ? size * 0.71 + 1 : Math.max(size * 0.71, 300 / view.zoom)
    const start = origin(doc, area, view)
    const left = Math.floor(Math.max(0, point.x - edge, -start.x / view.zoom)),
      top = Math.floor(Math.max(0, point.y - edge, -start.y / view.zoom))
    const w =
      Math.ceil(Math.min(doc.width, point.x + edge, (area.width - start.x) / view.zoom)) - left
    const h =
      Math.ceil(Math.min(doc.height, point.y + edge, (area.height - start.y) / view.zoom)) - top
    if (w <= 0 || h <= 0) return
    const ratio = Math.min(devicePixelRatio * view.zoom, 1, 480 / Math.max(w, h))
    const width = Math.max(1, Math.ceil(w * ratio)),
      height = Math.max(1, Math.ceil(h * ratio))
    const ctx = canvas.getContext('2d')!,
      img = ctx.createImageData(width, height),
      p = img.data,
      rgb: RGB = [0, 0, 0]
    const selection = doc.marquee?.active
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const x = left + ((i + 0.5) * w) / width,
          y = top + ((j + 0.5) * h) / height
        let a = state.clipped ? (fx?.custom ? 1 : tip.sample(x - point.x, y - point.y)) : 1
        if (!a) continue
        if (state.clipped && fx) a = fx.sample(x, y, a)
        if (selection) a *= at(selection, Math.floor(x), Math.floor(y)) / 255
        if (!a) continue
        const alpha = read(x, y, rgb)
        if (!alpha) continue
        const k = 4 * (j * width + i)
        for (let channel = 0; channel < 3; channel++)
          p[k + channel] = (state.invert ? 1 - rgb[channel]! : rgb[channel]!) * 255
        p[k + 3] = 255 * a * alpha
      }
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    ctx.putImageData(img, 0, 0)
    Object.assign(canvas.style, {
      left: start.x + left * view.zoom + 'px',
      top: start.y + top * view.zoom + 'px',
      width: w * view.zoom + 'px',
      height: h * view.zoom + 'px',
      opacity: String(state.opacity / 100),
      mixBlendMode: state.previewMode,
      imageRendering: state.quality === 'clNearest' ? 'pixelated' : 'auto',
    })
    canvas.hidden = false
  }
  return {
    clear,
    draw(t?: Tab, p?: Point, stroke?: Pick<ClonePlan, 'transform'>, dab?: Dab) {
      cancelAnimationFrame(id)
      if (!t || !p) {
        clear()
        return
      }
      id = requestAnimationFrame(() => {
        hide()
        try {
          paint(t, p, stroke, dab)
        } catch {
          clear()
        }
      })
    },
  }
}

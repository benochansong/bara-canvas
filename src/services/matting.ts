import { base, normalize, preset, type Config, type Profile } from '../engines/matting/settings'
import { get, update } from '../stores/refine'
import { push, display, stop } from './refine'
import { at, build, tile, type Mask } from '../engines/selection/mask'
import { surface } from '../engines/blend/renderer'
export function configure(p: Partial<Config>, key?: string) {
  const f = get()!.frame
  const mat = normalize({ ...base, ...f.mat, enabled: true, mode: 'mtCustom', ...p }, key)
  push({ ...f, mat }, key)
}
export function choose(mode: Profile) {
  const f = get()!.frame,
    s = f.mat ?? base
  configure({
    ...(mode === 'mtCustom' ? s : preset(mode)),
    enabled: true,
    mode,
    quality: s.quality,
    final: s.final,
  })
}
export function refineHair() {
  const v = get()!
  if (!v.frame.working.count && !v.frame.fg.count) return
  choose('mtHair')
  display({ mode: 'smSplit', left: 'mtSelection', right: 'mtComposite', before: false })
}
export function auto() {
  const f = get()!.frame
  push({
    ...f,
    mat: { ...(f.mat ?? base), enabled: true, adaptive: true },
    focus: undefined,
    zone: undefined,
    baseline: undefined,
  })
  display({ mode: 'mtTri', before: false })
}
export function recalc(full = false) {
  const f = get()!.frame
  push({
    ...f,
    mat: { ...(f.mat ?? base), enabled: true },
    ...(full ? { zone: undefined, focus: undefined, baseline: undefined } : {}),
  })
}
export function baseline(v: NonNullable<ReturnType<typeof get>>) {
  const r = v.preview
  if (!r?.evidence) return
  return {
    ...r,
    guide: undefined,
    mask: r.evidence.raw ?? r.mask,
    evidence: { ...r.evidence, estimates: undefined },
  }
}
export function focus() {
  const v = get()!,
    ev = v.preview?.evidence
  if (!ev) return
  const low = build(ev.confidence, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, r) =>
      at(ev.trimap, u, r) === 128 &&
      at(ev.confidence, u, r) < (v.frame.mat ?? base).threshold * 2.55
        ? 255
        : 0,
    ),
  )
  if (low.count) push({ ...v.frame, focus: low, baseline: baseline(v) })
  display({ mode: 'mtLow' })
}
export async function download(mask: Mask, label: string) {
  const v = get()
  if (!v || v.busy || v.error) return
  stop()
  update({ busy: 'output' })
  try {
    const g = surface(mask.width, mask.height)
    try {
      for (let y = 0; y < mask.height; y += 128) {
        const im = g.createImageData(mask.width, Math.min(128, mask.height - y))
        for (let i = 0; i < im.width * im.height; i++) {
          im.data[i * 4] =
            im.data[i * 4 + 1] =
            im.data[i * 4 + 2] =
              at(mask, i % mask.width, y + Math.floor(i / mask.width))
          im.data[i * 4 + 3] = 255
        }
        g.putImageData(im, 0, y)
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        g.canvas.toBlob(resolve, 'image/png'),
      )
      if (!blob) throw Error('smError')
      if (get()?.id !== v.id || get()?.revision !== v.revision || get()?.busy !== 'output') return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = label + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      update({ busy: undefined })
    } finally {
      g.canvas.width = 0
    }
  } catch {
    if (get()?.id === v.id) update({ error: 'smError', busy: undefined })
  }
}

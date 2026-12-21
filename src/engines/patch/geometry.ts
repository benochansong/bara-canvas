import type { Bounds, Size } from '../../core/types/geometry'
import { bounds, expand, intersection } from '../render/regions'
import { at, pixels, type Mask } from '../selection/mask'
import type { Draft, Options } from './model'
import { bounds as extent, rect } from '../transform/matrix'
import type { Snapshot } from '../clone/sampler'
import type { RGB } from '../blend/math'
import type { Input } from './model'
import { index } from '../healing/model'
export function transform(b: Bounds, o: Options) {
  const { sx, sy, dx, dy, rotation } = o
  if (
    ![dx, dy, sx, sy, rotation].every(Number.isFinite) ||
    sx < 1 ||
    sy < 1 ||
    sx > 1000 ||
    sy > 1000 ||
    Math.abs(rotation) > 180
  )
    throw Error('badTransform')
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2,
    r = (Math.PI * rotation) / 180,
    a = Math.cos(r),
    s = Math.sin(r),
    u = sx * (o.flipX ? -0.01 : 0.01),
    v = sy * (o.flipY ? -0.01 : 0.01)
  function forward(x: number, y: number) {
    return {
      x: cx + dx + (x - cx) * u * a - (y - cy) * v * s,
      y: cy + dy + (x - cx) * u * s + (y - cy) * v * a,
    }
  }
  function back(x: number, y: number) {
    const p = x - cx - dx,
      q = y - cy - dy
    return { x: cx + (p * a + q * s) / u, y: cy + (-p * s + q * a) / v }
  }
  const corners = rect(b, b).map((p) => forward(p.x, p.y)),
    region = extent(corners)
  const x = Math.floor(region.x + 1e-8),
    y = Math.floor(region.y + 1e-8)
  const moved = {
    x,
    y,
    width: Math.ceil(region.x + region.width - 1e-8) - x,
    height: Math.ceil(region.y + region.height - 1e-8) - y,
  }
  const dest = o.mode === 'ptDestination'
  return {
    corners,
    forward,
    back,
    source: dest ? b : moved,
    target: dest ? moved : b,
    read: dest ? back : forward,
  }
}
export function alpha(m: Mask, x: number, y: number, aa: boolean) {
  if (!aa) return at(m, Math.floor(x), Math.floor(y))
  const u = Math.floor(x - 0.5),
    v = Math.floor(y - 0.5),
    fx = x - 0.5 - u,
    fy = y - 0.5 - v
  return Math.round(
    (at(m, u, v) * (1 - fx) + at(m, u + 1, v) * fx) * (1 - fy) +
      (at(m, u, v + 1) * (1 - fx) + at(m, u + 1, v + 1) * fx) * fy,
  )
}
export function movedMask(m: Mask, o: Options) {
  const { back, target } = transform(m.box, { ...o, mode: 'ptDestination' })
  return pixels(m, target, (x, y) => {
    const p = back(x + 0.5, y + 0.5)
    return index(target, x, y) < 0 ? 0 : alpha(m, p.x, p.y, o.aa)
  })
}
export function radius(o: Options, b: Bounds) {
  return o.radius === 'hlCustom'
    ? o.distance
    : o.radius === 'hlSmall'
      ? 48
      : o.radius === 'hlMedium'
        ? 144
        : o.radius === 'hlLarge'
          ? 384
          : Math.round(
              Math.min(384, Math.max(72, Math.max(b.width, b.height) * 0.55)) *
                (o.quality === 'hlHigh' ? 1.2 : 1),
            )
}
export function windowFor(size: Size, d: Draft) {
  const { selection: m, o } = d
  if (!m?.count) throw Error('ptEmpty')
  const move = transform(m.box, o),
    target = intersection(bounds(size), o.auto ? expand(m.box, o.grow) : move.target)
  if (!target.width || !target.height) throw Error('ptEmpty')
  const box = intersection(bounds(size), expand(target, Math.max(6, Math.ceil(o.patch / 2))))
  const r = radius(o, target)
  let field = box
  if (o.auto) {
    const pad = o.area === 'selRect' ? Math.ceil(r / 2) : r
    field = intersection(bounds(size), expand(box, pad))
    if (o.area === 'ptAll' || d.invert) field = bounds(size)
    else if (d.include?.count) {
      const p = d.include.box,
        x = Math.min(field.x, p.x),
        y = Math.min(field.y, p.y)
      field = {
        x,
        y,
        width: Math.max(p.x + p.width, field.x + field.width) - x,
        height: Math.max(p.y + p.height, field.y + field.height) - y,
      }
    }
  }
  if (box.width * box.height > 1800000 || field.width * field.height > 4500000)
    throw Error('ptSize')
  return { move, box, field, target, r }
}
export function sampling(d: Draft, x: number, y: number, area: Bounds) {
  const { include, exclude, protection: p, o } = d
  if (p && o.guard !== 'ptTarget' && at(p, x, y)) return false
  const allowed =
    !!(include && at(include, x, y)) || (o.area !== 'hlCustom' && index(area, x, y) >= 0)
  return (allowed && !(exclude && at(exclude, x, y))) !== !!d.invert
}
export function prepare(s: Snapshot, d: Draft): Input {
  const { o, selection: m, protection: p } = d,
    { move, box, field: f, target, r } = windowFor(s.size, d)
  const n = box.width * box.height,
    mask = new Uint8Array(n),
    protectedMask = new Uint8Array(n),
    field = s.copy(f),
    allowed = new Uint8Array(f.width * f.height)
  const manual = o.auto ? undefined : { ...box, data: new Uint8ClampedArray(n * 4) }
  const read = s.sample(o.interpolation),
    rgb: RGB = [0, 0, 0]
  if (o.auto) {
    const base =
      o.area === 'ptAll' ? f : expand(target, o.area === 'selRect' ? Math.ceil(r / 2) : r)
    for (let i = 0; i < allowed.length; i++) {
      const x = f.x + (i % f.width),
        y = f.y + Math.floor(i / f.width)
      if (field.data[i * 4 + 3] === 255 && sampling(d, x, y, base)) allowed[i] = 1
    }
  }
  for (let i = 0; i < n; i++) {
    const x = box.x + (i % box.width),
      y = box.y + Math.floor(i / box.width)
    if (p && o.guard !== 'ptExclude' && at(p, x, y)) protectedMask[i] = 1
    if (o.auto || o.mode === 'ptSource') mask[i] = at(m!, x, y)
    if (manual) {
      const pos = move.read(x + 0.5, y + 0.5)
      if (o.mode === 'ptDestination' && index(target, x, y) >= 0)
        mask[i] = alpha(m!, pos.x, pos.y, o.aa)
      const a = read(pos.x, pos.y, rgb)
      if (a > 0) {
        for (let k = 0; k < 3; k++) manual.data[4 * i + k] = rgb[k]! * 255
        manual.data[4 * i + 3] = a * 255
      }
    }
  }
  return {
    box,
    field,
    mask,
    allowed,
    manual,
    protected: protectedMask,
    o,
    radius:
      o.area === 'ptAll' || d.include?.count || d.invert
        ? Math.max(f.width, f.height)
        : o.radius === 'hlAuto'
          ? Math.max(r, Math.ceil(Math.min(target.width, target.height) / 2) + 32)
          : r,
  }
}

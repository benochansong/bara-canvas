import type { Dab } from '../brush/path'
import type { Snapshot } from '../clone/sampler'
import { FilterField, mix, offset } from './filter'
import { inert, type Settings } from './model'
export interface Effect {
  serial: boolean
  start(d: Dab): boolean
  apply(
    out: Uint8ClampedArray,
    src: Uint8ClampedArray,
    i: number,
    value: number,
    selection: number,
    x: number,
    y: number,
  ): boolean
  finish(): void
  reset(): void
  clear(): void
}
export class StaticFilter implements Effect {
  readonly serial = false
  readonly field: FilterField
  private sample
  private rgb: [number, number, number] = [0, 0, 0]
  constructor(
    private source: Snapshot,
    private s: Settings,
    private opacity = 1,
    private mask = false,
    private separate = false,
  ) {
    this.field = new FilterField(source, s, mask)
    this.sample = source.sample('clNearest')
  }
  start(d: Dab) {
    if (this.s.blur === 'fbDirectional' && this.s.follow && d.direction !== undefined)
      this.field.angle(Math.round(d.direction / 5) * 5)
    return !inert(this.s)
  }
  apply(
    out: Uint8ClampedArray,
    src: Uint8ClampedArray,
    i: number,
    value: number,
    selection: number,
    x: number,
    y: number,
  ) {
    if (
      this.s.preserve &&
      !this.mask &&
      (this.separate ? this.sample(x, y, this.rgb) < 1 : !src[i + 3])
    )
      return false
    const t = this.field.tile(x, y)
    return mix(
      out,
      src,
      i,
      t.data,
      offset(t, x, y),
      value * selection * this.s.strength * 0.01 * this.opacity,
      this.s.preserve && !this.separate,
      this.mask,
    )
  }
  finish() {}
  reset() {
    this.field.clear()
  }
  clear() {
    this.reset()
    this.source.clear()
  }
}

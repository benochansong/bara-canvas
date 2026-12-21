import { plan, step as s, type Command, type Plan, type Op, mattes } from './settings'
const smooth = (r: number) => s('moSmooth', { r }),
  feather = (r: number) => s('moFeather', { r }),
  shift = (shift: number) => s('moShift', { shift }),
  dust = (min: number) => s('moIslands', { min }),
  hard = (amount: number) => s('moContrast', { amount })
const detail = { thin: true, seeds: true, background: true }
export const presets: Plan[] = [
  plan([dust(10), s('moHoles'), smooth(1), shift(0), feather(0.75), hard(12)]),
  plan([feather(6)]),
  plan([hard(80), s('moThreshold')]),
  plan([s('moContract', { r: 1 }), feather(0.6)]),
  plan([s('moContract', { r: 1 }), smooth(2), feather(0.5)]),
  plan([s('moThreshold'), dust(8), s('moClose', { r: 1, shape: 'moSquare' })]),
  plan([smooth(3), feather(1.5)]),
  plan([smooth(2), hard(15)], detail),
  plan([dust(16)]),
  plan([s('moHoles', { max: 40 }), s('moClose', { r: 1 })]),
  plan([smooth(4), hard(50)]),
  plan([s('moThreshold'), dust(3)], { eight: false, protect: true }),
  plan([s('moThreshold', { threshold: 105 }), dust(5), s('moClose', { shape: 'moSquare', r: 1 })], {
    ...detail,
    protect: true,
  }),
  plan([dust(3), smooth(1), shift(-1)], { ...detail, width: 5 }),
  plan([s('moClose', { r: 2, protectHoles: true, max: 9 }), hard(20)], { background: true }),
  plan([dust(12), smooth(2), shift(-0.6), feather(1.2)], { ...detail, strength: 70 }),
  plan([s('moExpand', { r: 10 }), s('moBorder', { side: 'moOutside' })]),
  plan([s('moBorder', { r: 7, aa: true, blur: 2, side: 'moOutside' })]),
  plan([s('moExpand', { r: 4 }), feather(24)]),
  plan([dust(128), s('moHoles', { max: 160 }), smooth(5), feather(2)], { protect: true }),
  plan([s('moOpen', { r: 1, shape: 'moDiamond' })], { ...detail, width: 2, connected: false }),
  plan([shift(-0.4), hard(24)]),
  plan([dust(15), s('moHoles', { max: 10 }), shift(-1), feather(1)]),
  plan([smooth(1), feather(1.45), hard(32)], { ...detail, width: 1 }),
  plan([s('moBand', { r: 3, ry: 5 }), feather(0.8)]),
]
export function initial(cmd: Command) {
  if (cmd === 'moCleanup') return presets[0]!
  if (cmd === 'moTitle' || mattes.some((m) => m === cmd)) return plan([s('moSmooth')])
  return plan([s(cmd as Op)])
}

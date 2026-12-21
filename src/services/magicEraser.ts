import { Tasks } from '../engines/color/tasks'
import { reader, sourceKey } from '../engines/color/source'
import { sample } from '../engines/magnetic/source'
import { initial } from '../engines/magnetic/settings'
import { sampleBox } from '../engines/color/sample'
import { createEngine } from '../engines/wand/engine'
import { defaults, type Settings } from '../engines/wand/settings'
import type { Drawing } from '../engines/brush/drawing'
import type { Point } from '../core/types/geometry'
import type { Tab } from '../stores/workspace'
import { valid, getTab } from './selection'
export function magic(t: Tab, p: Point, s: Drawing) {
  const tasks = new Tasks(
    () => new Worker(new URL('../workers/wand.worker.ts', import.meta.url), { type: 'module' }),
    createEngine,
  )
  const o: Settings = {
    ...defaults,
    source: s.all ? 'mgAll' : 'mgLayer',
    effects: s.all,
    metric: s.metric,
    size: s.sample,
    tolerance: s.tolerance,
    de76: s.tolerance,
    alphaTolerance: s.tolerance,
    aa: s.aa,
    contiguous: s.connected,
  }
  const key = sourceKey(t, o)
  const source = reader(t.doc, o)
  async function run() {
    const { width, height } = t.doc
    const seed = { x: Math.floor(p.x), y: Math.floor(p.y) }
    if (
      !sample(
        t.doc,
        { ...initial, source: o.source, effects: o.effects },
        sampleBox(t.doc, seed, 1),
        1,
      ).data[3]
    )
      return
    try {
      const result = await tasks.run(
        { doc: { width, height }, o, source: key, kind: 'wand', seed },
        source,
      )
      if (valid(t) && sourceKey(getTab()!, o) === key) return result
    } finally {
      tasks.clear()
    }
  }
  return { run, cancel: () => tasks.clear() }
}

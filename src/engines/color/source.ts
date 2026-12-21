import type { RasterDocument } from '../../core/document/model'
import { initial, type Tracking } from '../magnetic/settings'
import { sample, stamp } from '../magnetic/source'
import type { Tab } from '../../stores/workspace'
import type { Bounds } from '../../core/types/geometry'
type Options = Pick<Tracking, 'source' | 'effects'>
export const sourceKey = (t: Tab, o: Options) => [stamp(t), o.source, o.effects].join(':')
export const reader = (doc: RasterDocument, o: Options) => async (box: Bounds) =>
  sample(doc, { ...initial, ...o }, box, 1)

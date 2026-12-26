import {
  Sun,
  ChartColumn,
  ChartSpline,
  Aperture,
  Boxes,
  Flower2,
  Rainbow,
  Scale,
  CircleDashed,
  Camera,
  Shuffle,
  Blend,
  SwatchBook,
  FlipHorizontal,
  Layers,
  Contrast,
} from 'lucide-react'
import { useText } from '../../i18n'
import { kinds, defaults, type Kind } from '../../engines/adjust/model'
import type { Tab } from '../../stores/workspace'
import type { MenuItem } from '../menus/MenuBar'
import { insert } from './session'
import { Looks } from './looks'
const icons = {
  brightnessContrast: Sun,
  levels: ChartColumn,
  curves: ChartSpline,
  exposure: Aperture,
  vibrance: Flower2,
  hueSaturation: Rainbow,
  colorBalance: Scale,
  blackWhite: CircleDashed,
  photoFilter: Camera,
  channelMixer: Shuffle,
  grade: Aperture,
  lut: Boxes,
  colorReplace: SwatchBook,
  gradientMap: Blend,
  selectiveColor: SwatchBook,
  invert: FlipHorizontal,
  posterize: Layers,
  threshold: Contrast,
}
export function SymbolIcon({ kind }: { kind: Kind }) {
  const Icon = icons[kind],
    t = useText()
  return (
    <span className="aj-symbol" title={t[`aj${kind}`] + ' · ' + t[`ajTip${kind}`]}>
      <Icon size={17} />
    </span>
  )
}
export const adjustmentMenu = (tab?: Tab): MenuItem[] =>
  kinds.map((kind) => ({
    key: `aj${kind}`,
    hint: `ajTip${kind}`,
    section: 'ajNew',
    disabled: !tab || !!tab.pending || !!tab.solo,
    run: () => tab && insert(tab, [defaults(kind)]),
  }))
const sections: { ajTone: Kind[]; ajColor: Kind[]; ajCreative: Kind[] } = {
  ajTone: ['brightnessContrast', 'levels', 'curves', 'exposure'],
  ajColor: [
    'vibrance',
    'hueSaturation',
    'colorBalance',
    'photoFilter',
    'channelMixer',
    'selectiveColor',
  ],
  ajCreative: [
    'blackWhite',
    'grade',
    'lut',
    'gradientMap',
    'colorReplace',
    'invert',
    'posterize',
    'threshold',
  ],
}
export function Adjustments({ tab }: { tab?: Tab }) {
  const t = useText()
  return (
    <div className="aj">
      {(Object.keys(sections) as (keyof typeof sections)[]).map((key) => (
        <section key={key}>
          <h4>{t[key]}</h4>
          <div className="aj-grid">
            {sections[key].map((kind) => (
              <button
                disabled={!tab || !!tab.pending || !!tab.solo}
                key={kind}
                onClick={() => tab && insert(tab, [defaults(kind)])}
                title={t[`ajTip${kind}`]}
              >
                <SymbolIcon kind={kind} />
                {t[`aj${kind}`]}
              </button>
            ))}
          </div>
        </section>
      ))}
      {tab ? <Looks tab={tab} /> : t.noDoc}
      <p>{t.ajEditTip}</p>
    </div>
  )
}

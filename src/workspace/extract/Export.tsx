import { useState } from 'react'
import { decode, map } from '../../core/chroma/math'
import { native, output } from '../../core/chroma/palette/files'
import { pngCard } from '../../core/chroma/palette/card'
import { toPalette } from '../../core/chroma/extract/interpret'
import {
  reportOptions,
  templates,
  dimensions,
  report,
  summary,
  csv,
} from '../../core/chroma/extract/report'
import { download } from '../harmony/Tools'
import { Options, useT } from '../chroma/controls'
import { type Jobs } from './jobs'
import { Check, Num } from './Controls'
const formats = [
  'JSON',
  'CSV',
  'TXT',
  'CSS',
  'SCSS',
  'HEX',
  'RGB',
  'Normalized RGBA',
  'Linear RGB',
  'bpalette',
  'bcolorlib',
] as const
export function Export({ j }: { j: Jobs }) {
  const t = useT(),
    [o, edit] = useState(reportOptions),
    [format, set] = useState<(typeof formats)[number]>('JSON'),
    [size, change] = useState<keyof typeof dimensions>('1920 × 1080')
  const a = j.a!,
    r = a.r
  function write() {
    const p = toPalette(r, r.extractedColors, o.title, '', o.include)
    const data =
      format === 'JSON'
        ? JSON.stringify({ title: o.title, notes: o.notes, ...summary(r, o.include) }, null, 2)
        : format === 'CSV'
          ? csv(r, o.title)
          : format === 'Linear RGB'
            ? p.swatches.map((g) => map(g.color.v, decode).join(', ')).join('\n')
            : format === 'bpalette'
              ? native(p)
              : format === 'bcolorlib'
                ? native([p])
                : output(p, format)
    download(
      'Analysis.' +
        (['HEX', 'RGB', 'Normalized RGBA', 'Linear RGB'].includes(format)
          ? 'txt'
          : format.toLowerCase()),
      data,
    )
  }
  const svg = () => report(a, o, j.b)
  return (
    <>
      <div className="ea-cap">{t('Export Analysis', '분석 내보내기')}</div>
      <input
        aria-label="Title"
        value={o.title}
        maxLength={128}
        onChange={(e) => edit({ ...o, title: e.target.value })}
      />
      <textarea
        aria-label="Notes"
        placeholder={t('Notes', '메모')}
        maxLength={500}
        value={o.notes}
        onChange={(e) => edit({ ...o, notes: e.target.value })}
      />
      <Check
        label={t('Include source names in data', '데이터에 원본 이름 포함')}
        value={o.include}
        on={(include) => edit({ ...o, include })}
      />
      <div className="ea-row">
        <Options label="Format" items={formats} value={format} on={set} />
        <button onClick={() => j.guard(write)}>{t('Download', '다운로드')}</button>
      </div>
      <div className="ea-cap">{t('Export Report', '보고서 내보내기')}</div>
      <Options
        label="Template"
        items={templates}
        value={o.template}
        on={(template) => edit({ ...o, template })}
      />
      <Options
        label="Size"
        items={Object.keys(dimensions) as (keyof typeof dimensions)[]}
        value={size}
        on={(s) => {
          change(s)
          const [width, height] = dimensions[s]
          edit({ ...o, width, height })
        }}
      />
      {size === 'Custom' &&
        (['width', 'height'] as const).map((k) => (
          <Num
            key={k}
            label={k}
            min={320}
            max={8192}
            value={o[k]}
            on={(v) => edit({ ...o, [k]: v })}
          />
        ))}
      <Check
        label={t('Embed preview', '미리보기 포함')}
        value={o.preview}
        on={(preview) => edit({ ...o, preview })}
      />
      <div className="ea-actions">
        <button onClick={() => j.guard(() => download('Report.svg', svg()))}>SVG</button>
        <button
          className="ea-primary"
          onClick={() =>
            j.guard(async () => download('Report.png', await pngCard(svg(), o.width, o.height)))
          }
        >
          PNG
        </button>
      </div>
      <small>
        {t(
          'Uses unfiltered analysis. Long text is abbreviated. Comparison uses reference B.',
          '원본 분석 결과를 사용합니다. 긴 문구는 줄여 표시하며 비교 템플릿은 참고 이미지 B를 사용합니다.',
        )}
      </small>
    </>
  )
}

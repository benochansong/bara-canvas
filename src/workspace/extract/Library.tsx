import { openGradient } from '../../services/gradients'
import { fromRows } from '../../core/chroma/gradient/bridge'
import { useState } from 'react'
import { choose, maskActive } from '../../stores/brush'
import { ui, swatch } from '../../stores/chroma'
import { storePalette, usePalettes } from '../../stores/palette'
import { hex } from '../../core/chroma/text'
import { bytes, coords, mapped, type Color } from '../../core/chroma/math'
import { applyStyle, harmonyOf } from '../../core/chroma/palette/bridge'
import { insert } from '../../core/chroma/palette/commands'
import { copyItems, projectSchema, type Palette } from '../../core/chroma/palette/model'
import { publish } from '../../services/smart'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { accessMask } from '../../services/masks'
import { modes, type Mode } from '../../engines/selection/mask'
import { percentages, toPalette } from '../../core/chroma/extract/interpret'
import type { Target, Mapping } from '../../core/chroma/extract/map'
import type { Extracted } from '../../core/chroma/extract/cluster'
import type { Analysis } from '../../core/chroma/extract/engine'
import { Options, useT } from '../chroma/controls'
import { Editor } from '../chroma/Picker'
import { Check, Num } from './Controls'
import { Pair } from './Insights'
import { type Jobs, isLive } from './jobs'
import { type PickColor, pc } from './Charts'
export const setInk = (c: Color, slot: 'foreground' | 'background' = 'foreground') =>
  choose(slot, { hex: hex(mapped(c)), alpha: c.a * 100 }, c)
export function Library({
  j,
  r,
  list,
  selected,
  pick,
  target,
  update,
  other,
}: {
  j: Jobs
  r: Analysis
  list: Extracted[]
  selected: Extracted[]
  pick: PickColor
  target: Target
  update: (p: Partial<Mapping>) => void
  other: number
}) {
  const t = useT(),
    { tab, guard, notice } = j
  const [name, set] = useState('Image colors'),
    [tags, tag] = useState(''),
    [favorite, star] = useState(false),
    [only, toggle] = useState(false),
    [source, include] = useState(false)
  const [roles, role] = useState<Record<string, string>>({}),
    [draft, preview] = useState<{
      kind: 'colorOverlay' | 'stroke'
      url: string
      hex: string
      tab: typeof tab
    }>(),
    [editor, edit] = useState(false),
    [dest, where] = useState(''),
    [mode, switchTo] = useState<Mode>('replace'),
    [inverse, flip] = useState(false)
  const history = usePalettes((s) => s.history.now.user),
    [ratios, reference] = useState(false)
  const g = selected[0] ?? list[0],
    m = target.map
  if (!g)
    return (
      <p>
        {t(
          'No colors. Check coverage, alpha and filters.',
          '색상이 없습니다. 영역과 알파, 필터를 확인하세요.',
        )}
      </p>
    )
  const p = () => ({
    ...toPalette(
      r,
      (only ? selected : list).map((v) => ({ ...v, role: roles[v.id]?.trim() || v.role })),
      name,
      tags,
      source,
    ),
    favorite,
  })
  const { color } = g
  const shares = percentages(list.map((v) => v.percentage)),
    global = percentages([...list.map((v) => v.percentage), other])
  const live = isLive(tab, r) && !!j.a?.preview
  const user = history.filter((p) => !p.locked && !p.deleted)
  const append = user.find((p) => p.id === dest)
  const style = (kind: 'stroke' | 'colorOverlay') => {
    if (!tab || tab.pending || tab.solo || maskActive(tab) || !tab.selected.length) return
    try {
      return applyStyle(tab.doc, tab.selected, kind, color)
    } catch {
      return
    }
  }
  function save(commit: () => unknown) {
    guard(async () => {
      await commit()
      notice(t('Palette saved', '팔레트 저장 완료'))
    })
  }
  return (
    <>
      <div className="ea-row">
        <strong>
          {t('Extracted palette', '추출 팔레트')} · {list.length}
        </strong>
        <small>{t('Whole / filtered', '전체 / 필터')}</small>
      </div>
      <button
        disabled={!tab || !list.length}
        onClick={() =>
          guard(() => {
            openGradient('', fromRows(name, p().swatches, 'Weight'))
            ui({ analyzer: false })
          })
        }
      >
        {t('Create gradient', '그라디언트 생성')}
      </button>
      <div className="ea-colors">
        {list.map((v, i) => (
          <button
            key={v.id}
            title={v.role + ' · ' + t('Ctrl to select multiple', 'Ctrl로 다중 선택')}
            aria-pressed={selected.includes(v)}
            onClick={(e) => pick(v, e.ctrlKey || e.metaKey)}
          >
            <i style={{ background: hex(v.color) }} />
            <small>{v.rank}</small>
            <b>{v.name}</b>
            <span>{global[i]}%</span>
            <small>{shares[i]}%</small>
          </button>
        ))}
      </div>
      <div className="ea-row">
        <small>
          {t('Excluded', '제외')} {global.at(-1)}%
        </small>
        <small>
          {r.settings.pixel
            ? t('Actual pixel', '대표 픽셀')
            : t('Calculated centers', '계산한 중심색')}
        </small>
      </div>
      <div className="ea-sample" style={{ background: hex(color) }} />
      <div className="ea-row">
        <strong>{g.name}</strong>
        <span>
          RGB {bytes(color).join(' ')} · α {pc(color.a)}
        </span>
      </div>
      <small>
        OKLCH{' '}
        {coords(color, 'oklch')
          .map((v) => v.toFixed(3))
          .join(' / ')}{' '}
        · S {coords(color, 'hsv')[1].toFixed(1)}%<br />
        {r.full ? '' : '≈'} {g.pixelCount.toFixed(1)} px · w {g.weightedCount.toFixed(2)} · (
        {g.representativePixel.x}, {g.representativePixel.y})
      </small>
      <input
        aria-label="Role"
        value={roles[g.id] ?? g.role}
        maxLength={64}
        onChange={(e) => role({ ...roles, [g.id]: e.target.value })}
      />
      <small>{t('Ctrl + click for multiple colors', 'Ctrl + 클릭으로 다중 선택')}</small>
      <Pair list={selected} />
      <div className="ea-actions">
        <button onClick={() => setInk(color)}>{t('Foreground', '전경색')}</button>
        <button onClick={() => setInk(color, 'background')}>{t('Background', '배경색')}</button>
        <button
          onClick={() => guard(() => navigator.clipboard.writeText(hex(color, color.a !== 1)))}
        >
          {t('Copy HEX', 'HEX 복사')}
        </button>
        <button onClick={() => edit(true)}>{t('Picker', '피커')}</button>
        <button
          onClick={() => {
            if (!swatch(color)) notice(t('Storage full', '저장 공간 부족'))
          }}
        >
          {t('Swatch +', '견본 +')}
        </button>
        <button
          onClick={() =>
            guard(() => ui({ harmony: true, harmonySeed: harmonyOf(p()), analyzer: false }))
          }
        >
          {t('Harmony Studio', '배색 스튜디오')}
        </button>
        {(['colorOverlay', 'stroke'] as const).map((k) => (
          <button
            key={k}
            disabled={!style(k)}
            onClick={() =>
              guard(() => {
                const doc = style(k)
                if (!doc) return
                const scale = Math.max(1, doc.width / 460, doc.height / 320)
                const el = document.createElement('canvas')
                const width = (el.width = Math.ceil(doc.width / scale)),
                  height = (el.height = Math.ceil(doc.height / scale))
                const p = sample(
                  doc,
                  { ...initial, effects: true, source: 'mgAll' },
                  { x: 0, y: 0, width, height },
                  scale,
                )
                el.getContext('2d')!.putImageData(
                  new ImageData(Uint8ClampedArray.from(p.data), width, height),
                  0,
                  0,
                )
                preview({ kind: k, url: el.toDataURL(), hex: hex(color), tab })
              })
            }
          >
            {k === 'stroke' ? t('Stroke', '선') : t('Fill', '채우기')}
          </button>
        ))}
      </div>
      {draft && draft.tab === tab && draft.hex === hex(color) && (
        <>
          <img
            src={draft.url}
            alt={t('Layer style preview', '레이어 스타일 미리보기')}
            style={{ width: '100%', objectFit: 'contain' }}
          />
          <div className="ea-actions">
            <button
              onClick={() =>
                guard(() => {
                  const doc = style(draft.kind)
                  if (doc && tab) publish(tab, 'paletteEdit', doc)
                  preview(undefined)
                })
              }
            >
              {t('Apply style', '스타일 적용')}
            </button>
            <button onClick={() => preview(undefined)}>{t('Cancel', '취소')}</button>
          </div>
        </>
      )}
      <details open>
        <summary>
          {t('Color Map', '색상 위치 지도')} · {selected.length}
        </summary>
        <Num
          label={t('Tolerance ΔOK', '허용 차이 ΔOK')}
          value={m.tolerance}
          max={1}
          step={0.005}
          on={(v) => update({ tolerance: v, view: 'Coverage' })}
        />
        <input
          type="range"
          aria-label="Tolerance"
          min={0}
          max={0.4}
          step={0.001}
          value={m.tolerance}
          onChange={(e) => update({ tolerance: +e.target.value, view: 'Coverage' })}
        />
        <Num
          label={t('Softness', '부드러움')}
          value={m.softness}
          max={0.5}
          step={0.005}
          on={(v) => update({ softness: v, view: 'Coverage' })}
        />
        <div className="ea-row">
          <Options label="Selection mode" items={modes} value={mode} on={switchTo} />
          <Check label={t('Invert', '반전')} value={inverse} on={flip} />
        </div>
        <div className="ea-actions">
          <button
            disabled={!live || !!j.busy}
            onClick={() => guard(() => j.select(target, mode, inverse))}
          >
            {t('Create selection', '선택 영역 생성')}
          </button>
          <button
            disabled={!live || !!j.busy}
            onClick={() => guard(() => j.select(target, 'save', inverse))}
          >
            {t('Save selection', '선택 저장')}
          </button>
          <button
            disabled={!live || !!j.busy || !tab || !accessMask(tab).create}
            onClick={() => guard(() => j.select(target, 'mask', inverse))}
          >
            {t('Layer mask', '레이어 마스크')}
          </button>
        </div>
      </details>
      <div className="ea-cap">{t('Save to Library', '라이브러리에 저장')}</div>
      <input
        value={name}
        aria-label="Palette name"
        maxLength={128}
        onChange={(e) => set(e.target.value)}
      />
      <input
        value={tags}
        aria-label="Tags"
        placeholder={t('Tags, comma separated', '태그, 쉼표로 구분')}
        maxLength={128}
        onChange={(e) => tag(e.target.value)}
      />
      <div className="ea-actions">
        <Check label={t('Selected only', '선택 색만')} value={only} on={toggle} />
        <Check label={t('Favorite', '즐겨찾기')} value={favorite} on={star} />
      </div>
      <Check label={t('Include source name', '원본 이름 포함')} value={source} on={include} />
      <div className="ea-actions">
        <button className="ea-primary" onClick={() => save(() => storePalette(p()))}>
          {t('Save to Library', '라이브러리에 저장')}
        </button>
        <button
          disabled={!tab || !!tab.pending || !!tab.solo}
          onClick={() =>
            save(() => {
              if (tab) {
                const palettes = projectSchema.parse([
                  ...(tab.doc.palettes ?? []),
                  { ...p(), scope: 'project' },
                ])
                publish(tab, 'paletteEdit', { ...tab.doc, palettes })
              }
            })
          }
        >
          {t('Save to project', '프로젝트에 저장')}
        </button>
        <button onClick={() => ui({ palettes: { items: [p()] }, analyzer: false })}>
          {t('Review in Library', '라이브러리에서 검토')}
        </button>
      </div>
      <div className="ea-row">
        <select value={dest} aria-label="Existing palette" onChange={(e) => where(e.target.value)}>
          <option value="">—</option>
          {user.map((p: Palette) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          disabled={!append}
          onClick={() => save(() => storePalette(insert(append!, copyItems(p().swatches)), append))}
        >
          {t('Append', '추가')}
        </button>
      </div>
      <Check label="60 / 30 / 10" value={ratios} on={reference} />
      {ratios &&
        [60, 30, 10].map((v, i) => (
          <div key={v}>
            {v}% · Δ {((list[i]?.percentage ?? 0) - v).toFixed(2)} pp
          </div>
        ))}
      {editor && (
        <Editor
          slot="foreground"
          studio
          seed={color}
          onChoose={(c) => {
            if (c) setInk(c)
            edit(false)
          }}
        />
      )}
    </>
  )
}

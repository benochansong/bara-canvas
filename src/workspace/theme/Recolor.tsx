import { useState } from 'react'
import { type State, Range, Check, List, Ink } from './ui'
import { useT } from '../chroma/controls'
import { insert } from '../../services/themes'
import { inspect, project, bind } from '../../core/chroma/theme/properties'
import { type Color } from '../../core/chroma/math'
import { Resolver } from '../../core/chroma/theme/graph'
import { key } from '../../core/chroma/theme/model'
import { sliders, adjust, criteria, replace, start, mapping } from '../../core/chroma/theme/replace'
import { hex, fromHex } from '../../core/chroma/text'
import { ink } from '../../stores/brush'
import { visible } from '../../core/chroma/palette/model'
import { collections } from '../../core/chroma/palette/collections'
import { LayerTree } from '../../core/layer/tree'
export function Recolor({ x }: { x: State }) {
  const t = useT(),
    { d, tab } = x,
    smart = x.page === 8,
    all = [...(tab.doc.palettes ?? []), ...collections]
  const [state, store] = useState(() => ({
    slider: 'Hue' as (typeof sliders)[number],
    n: 0,
    o: start(fromHex(ink().hex), x.c),
    link: false,
    scope: smart ? 'Raster' : 'Document',
    include: false,
    child: true,
    palette: '0',
  }))
  const { o, scope } = state
  function update(part: Partial<typeof state>) {
    const s = { ...state, ...part }
    store(s)
    x.guard(() => {
      const r = new Resolver(d.book)
      const transform = (c: Color) => (smart ? replace(c, s.o) : adjust(c, s.slider, s.n, x.c))
      if (s.scope === 'Raster') {
        const doc = insert(d.doc, s.o)
        const targets = inspect(doc).filter(
          (p) => p.layer === doc.activeLayerId && p.path === 'Replace:' + s.o.pairs[0]!.id,
        )
        x.draft({ doc, book: s.link ? bind(doc, d.book, targets, x.v) : d.book })
        return
      }
      if (s.scope === 'Global' || s.scope === 'Group') {
        const tokens = d.book.tokens.map((p) =>
          p.locked ||
          p.derive ||
          !(s.scope === 'Group' ? p.category === x.v.category : p.id === x.v.id)
            ? p
            : { ...p, color: transform(p.color), updatedAt: Date.now() },
        )
        x.draft({ doc: d.doc, book: { ...d.book, tokens } })
        return
      }
      const tree = new LayerTree(d.doc.layers),
        refs = new Map(d.book.refs.map((p) => [key(p), p]))
      const layers = new Set(tab.selected)
      for (const l of d.doc.layers)
        if (s.child && tree.ancestors(l).some((a) => layers.has(a.id))) layers.add(l.id)
      const literals = new Map<string, Color>()
      for (const p of inspect(project(d.doc, d.book, undefined, r).doc)) {
        if (
          p.locked ||
          p.gradient ||
          (!s.include && p.hidden) ||
          (s.scope === 'Selected' && !layers.has(p.layer)) ||
          (s.scope === 'Checked' && !x.checked.some((i) => key(i) === key(p)))
        )
          continue
        const c = transform(p.color)
        if (c === p.color) continue
        const ref = refs.get(key(p))
        if (ref?.type === 'color') refs.set(key(p), { ...ref, local: c })
        else literals.set(key(p), c)
      }
      const book = { ...d.book, refs: [...refs.values()] }
      const result = project(d.doc, book, literals, r)
      x.draft({ doc: result.doc, book, count: result.count })
    })
  }
  const selection = smart
    ? ['Raster', 'Document', 'Selected', 'Checked', 'Global', 'Group']
    : ['Document', 'Selected', 'Checked', 'Global', 'Group']
  const change = (a: Partial<typeof o>) => update({ o: { ...o, ...a } })
  const colors = [
    ...new Map(
      inspect(d.doc)
        .filter((p) => !p.gradient)
        .map((p) => [hex(p.color, true), p.color]),
    ).values(),
  ].slice(0, 32)
  const palettes = visible(all[+state.palette]!)
  return (
    <>
      <List
        name={t('Scope', '범위')}
        value={scope}
        items={selection}
        labels={[
          ...(smart ? [t('Raster · adjustment', '래스터 · 조정 레이어')] : []),
          t('Document', '문서'),
          t('Selected layers', '선택 레이어'),
          t('Checked properties', '선택 속성'),
          t('Global · base', '글로벌 · 기본'),
          t('Token group', '토큰 그룹'),
        ]}
        on={(scope) => update({ scope })}
      />
      {scope === 'Raster' ? (
        <>
          <Check
            name={t('Link first target', '첫 번째 교체색 연결') + ' · ' + x.v.name}
            value={state.link}
            on={(link) => update({ link })}
          />
          <small>
            {t(
              'Above active layer. Uses active selection as mask. Preserves alpha.',
              '활성 레이어 위에 추가합니다. 선택 영역을 마스크로 사용하며 알파를 보존합니다.',
            )}
          </small>
        </>
      ) : (
        <>
          <Check
            name={t('Include hidden', '숨김 포함')}
            value={state.include}
            on={(include) => update({ include })}
          />
          <Check
            name={t('Include nested selection', '선택 그룹 하위 포함')}
            value={state.child}
            on={(child) => update({ child })}
          />
          <small>
            {t(
              'Linked properties receive local overrides.',
              '연결된 속성은 개별 재정의로 저장됩니다.',
            )}
          </small>
        </>
      )}
      {smart ? (
        <>
          <List
            name={t('Match', '일치 기준')}
            value={o.criteria}
            items={criteria}
            on={(criteria) => change({ criteria })}
          />
          <Range
            name={t('Tolerance', '허용 오차')}
            value={o.tolerance}
            max={o.criteria === 'RGB' ? 442 : 180}
            step={0.1}
            on={(tolerance) => change({ tolerance })}
          />
          <Range
            name={t('Softness', '부드러움')}
            value={o.softness}
            on={(softness) => change({ softness })}
          />
          <div className="ts-row">
            {(['light', 'chroma', 'texture', 'neutrals'] as const).map((k, i) => (
              <Check
                key={k}
                value={o[k]}
                on={(f) => change({ [k]: f })}
                name={t('Keep ' + k, ['명도 유지', '색도 유지', '질감 유지', '무채색 보호'][i]!)}
              />
            ))}
          </div>
          <strong>{t('Original → replacement', '원본 → 교체색')}</strong>
          {o.pairs.map((p, i) => {
            const updatePair = (v: Partial<typeof p>) =>
              change({ pairs: o.pairs.map((a) => (p === a ? { ...a, ...v } : a)) })
            return (
              <div className="ts-row" key={p.id}>
                <Check name="" value={p.enabled} on={(enabled) => updatePair({ enabled })} />
                <Ink c={p.from} on={(c) => x.pick(c, (from) => updatePair({ from }))} /> →{' '}
                <Ink
                  c={i === 0 && state.link ? x.c : p.to}
                  on={(c) => x.pick(c, (to) => updatePair({ to }))}
                />
                <button
                  disabled={!i}
                  onClick={() => {
                    const pairs = o.pairs.slice()
                    pairs.splice(i, 1)
                    pairs.splice(i - 1, 0, p)
                    change({ pairs })
                  }}
                >
                  ↑
                </button>
                <button
                  disabled={o.pairs.length === 1}
                  onClick={() => change({ pairs: o.pairs.filter((a) => a !== p) })}
                >
                  ×
                </button>
              </div>
            )
          })}
          <div className="ts-row">
            <button
              disabled={o.pairs.length === 32}
              onClick={() =>
                change({
                  pairs: [...o.pairs, mapping(x.checked[0]?.color ?? fromHex(ink().hex), x.c)],
                })
              }
            >
              ＋ {t('Mapping', '매핑')}
            </button>
            <button onClick={() => change({ protected: [...o.protected, x.c] })}>
              {t('Protect', '보호')} <Ink c={x.c} />
            </button>
            {o.protected.map((c, i) => (
              <button
                key={i}
                onClick={() => change({ protected: o.protected.filter((p) => p !== c) })}
              >
                <Ink c={c} />×
              </button>
            ))}
          </div>
          <List
            name={t('Palette', '팔레트')}
            items={all.map((_, i) => String(i))}
            labels={all.map((p) => p.name)}
            value={state.palette}
            on={(palette) => store({ ...state, palette })}
          />
          <button
            disabled={!colors.length || !palettes.length}
            onClick={() =>
              change({
                pairs: colors.map((c, i) => mapping(c, palettes[i % palettes.length]!.color)),
              })
            }
          >
            {t('Map document colors to palette', '문서 색상을 팔레트에 매핑')}
          </button>
        </>
      ) : (
        <>
          <List
            name={t('Adjustment', '조정')}
            value={state.slider}
            items={sliders}
            on={(slider) => update({ slider, n: 0 })}
          />
          <Range
            name={t('Amount', '강도')}
            value={state.n}
            min={['Mix', 'Tint', 'Shade'].includes(state.slider) ? 0 : -1}
            on={(n) => update({ n })}
          />
          <button onClick={() => x.go(8)}>{t('Replace palette', '팔레트 교체')}</button>
        </>
      )}
      <button onClick={() => update({})}>{t('Refresh preview', '미리보기 갱신')}</button>
    </>
  )
}

import { Analysis } from './Analysis'
import { useEffect, useMemo, useState } from 'react'
import { Crosshair, Lock, Unlock, Move, Trash2, X } from 'lucide-react'
import { measure } from '../../core/chroma/sample'
import { sources, modes, sizes } from '../../core/chroma/config'
import { base, type Marker } from '../../core/chroma/profile'
import { bytes, coords, inside, luminance, type Color } from '../../core/chroma/math'
import { distance } from '../../core/chroma/mix'
import { hex, numberText } from '../../core/chroma/text'
import { screenPoint, type View } from '../../engines/render/coordinates'
import { library, useLibrary, sampling, ui, useChroma } from '../../stores/chroma'
import { choose } from '../../stores/brush'
import type { Point, Size } from '../../core/types/geometry'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { publish } from '../../services/smart'
import { useText } from '../../i18n'
import { Options, pretty, rgba, useT, modelName, spaceName } from './controls'
import { Transfer } from './Library'
import { safeMeasure, pointAt } from './sampling'
export function Samples({ extra = false }: { extra?: boolean }) {
  const o = useLibrary((s) => s.prefs.sample),
    t = useT()
  const labels = {
    rendered: t('Rendered document', '렌더링 문서'),
    current: t('Current layer', '현재 레이어'),
    below: t('Current and below', '현재 및 아래 레이어'),
    visible: t('Visible layers', '표시 레이어'),
    group: t('Group composite', '그룹 합성'),
    smart: t('Smart object result', '스마트 오브젝트 결과'),
    channel: t('Channel', '채널'),
    weighted: t('Alpha weighted', '알파 가중 평균'),
    mean: t('Mean', '산술 평균'),
    median: t('Median', '중앙값'),
    linear: t('Linear mean', '선형 평균'),
  }
  const channels = useWorkspace((s) => current(s)?.doc.channels?.items)
  return (
    <>
      <Options
        label={t('Sample source', '샘플링 대상')}
        value={o.source}
        items={sources}
        on={(source) => sampling({ source })}
        display={(s) => labels[s]}
      />
      {o.source === 'channel' && (
        <select
          aria-label={labels.channel}
          value={o.channel}
          onChange={(e) => sampling({ channel: e.target.value })}
        >
          {[...'RGBA'].map((c) => (
            <option key={c}>{c}</option>
          ))}
          {channels?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label={t('Sample size', '샘플링 크기')}
        value={o.size}
        onChange={(e) => sampling({ size: +e.target.value as typeof o.size })}
      >
        {sizes.map((n) => (
          <option key={n} value={n}>
            {n === 1 ? t('Point', '단일 픽셀') : n + ' × ' + n}
          </option>
        ))}
      </select>
      <Options
        label={t('Average', '평균 방식')}
        value={o.mode}
        items={modes}
        on={(mode) => sampling({ mode })}
        display={(s) => labels[s]}
      />
      {extra && (
        <div className="bc-flags">
          {(['alpha', 'ignore', 'before'] as const).map((k, i) => (
            <label key={k}>
              <input type="checkbox" checked={o[k]} onChange={() => sampling({ [k]: !o[k] })} />
              {
                [
                  t('Sample alpha', '알파 샘플링'),
                  t('Ignore transparent', '투명 픽셀 제외'),
                  t('Before adjustments', '조정 전'),
                ][i]
              }
            </label>
          ))}
        </div>
      )}
    </>
  )
}
export function Markers({ tab, view, area }: { tab: Tab; view: View; area: Size }) {
  const open = useChroma((s) => s.inspector)
  return open ? (
    <>
      {tab.doc.chroma?.points.map((q, i) => {
        const p = screenPoint({ x: q.x + 0.5, y: q.y + 0.5 }, tab.doc, area, view)
        return p.x >= 0 && p.y >= 0 && p.x < area.width && p.y < area.height ? (
          <span key={q.id} className="bc-mark" style={{ left: p.x, top: p.y }}>
            {i + 1}
          </span>
        ) : null
      })}
    </>
  ) : null
}
function Info({ tab, c, p, refColor }: { tab: Tab; c: Color; p: Point; refColor?: Color }) {
  const t = useT(),
    o = useLibrary((s) => s.prefs.sample),
    profile = tab.doc.chroma ?? base
  const display = profile.interpretation === 'data' ? 'Data' : spaceName[profile.space]
  const name = tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.name
  return (
    <div className="bc-read">
      <div className="bc-line">
        <button
          style={{ background: rgba(c), width: 32 }}
          title={t('Use as foreground', '전경색으로 사용')}
          onClick={() => choose('foreground', { hex: hex(c), alpha: c.a * 100 }, c)}
        />
        <b>{hex(c, true)}</b> X {p.x} · Y {p.y}
      </div>
      <small>
        {o.source === 'rendered' || o.source === 'visible'
          ? tab.doc.name
          : o.source === 'channel'
            ? o.channel
            : name}{' '}
        · {display} · {inside(c) ? t('In gamut', '색역 내부') : t('Out of gamut', '색역 범위 초과')}
      </small>
      <div>
        RGBA{' '}
        <b>
          {bytes(c).join(' ')} / {numberText(c.a * 100, 2)}%
        </b>
      </div>
      {profile.space !== 'srgb' && (
        <div>
          RGB <b>{pretty(coords(c, 'rgb', profile.space), 5)}</b>
        </div>
      )}
      {(['hsl', 'hsv', 'lab', 'oklab', 'oklch'] as const).map((m) => (
        <div key={m}>
          {modelName(m)}
          <b>{pretty(coords(c, m), m.startsWith('ok') ? 5 : 2)}</b>
        </div>
      ))}
      <div>
        {t('Relative luminance', '상대 휘도')}
        <b>{numberText(luminance(c), 5)}</b>
      </div>
      {refColor && (
        <>
          <div>
            ΔE₀₀ / ΔE₇₆
            <b>
              {numberText(distance(refColor, c), 3)} / {numberText(distance(refColor, c, '76'), 3)}
            </b>
          </div>
          <div>
            Δ RGB / OKLab
            <b>
              {numberText(distance(refColor, c, 'rgb'), 4)} /{' '}
              {numberText(distance(refColor, c, 'ok'), 4)}
            </b>
          </div>
        </>
      )}
      <Transfer c={c} />
    </div>
  )
}
export function Inspector({ tab }: { tab: Tab }) {
  const t = useT(),
    txt = useText(),
    [pos, setPos] = useState<Point>(),
    [fixed, freeze] = useState<{ p: Point; c: Color }>(),
    [ref, compare] = useState<Color>()
  const [arm, aim] = useState(false)
  const [move, relocate] = useState(''),
    [offset, setOffset] = useState<Point>(),
    [failed, fail] = useState(false)
  const o = useLibrary((s) => s.prefs.sample),
    placing = useChroma((s) => s.placing)
  const profile = tab.doc.chroma ?? base,
    points = profile.points
  function commit(list: Marker[]) {
    try {
      publish(tab, 'chromaPoints', { ...tab.doc, chroma: { ...profile, points: list } })
      fail(false)
    } catch {
      fail(true)
    }
  }
  const measured = useMemo(
    () => points.map((p) => safeMeasure(tab.doc, p, o)),
    [tab.doc, points, o],
  )
  const live = useMemo(
    () => (pos && !fixed ? safeMeasure(tab.doc, pos, o) : undefined),
    [o, pos, tab.doc, fixed],
  )
  const c = fixed?.c ?? live,
    p = fixed?.p ?? pos
  useEffect(() => {
    let frame = 0
    function track(e: PointerEvent) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        setPos(
          e.target instanceof HTMLCanvasElement && e.target.matches('.stage canvas')
            ? pointAt(tab, e)
            : undefined,
        )
      })
    }
    function down(e: PointerEvent) {
      if (
        !(placing || arm) ||
        e.button !== 0 ||
        !(e.target instanceof HTMLCanvasElement && e.target.matches('.stage canvas'))
      )
        return
      e.stopImmediatePropagation()
      e.preventDefault()
      const p = pointAt(tab, e)
      if (!p) return
      try {
        const value = measure(tab.doc, p, library().prefs.sample)
        if (!value) throw Error()
        if (!placing) {
          freeze({ p, c: value })
          aim(false)
          fail(false)
          return
        }
        const profile = tab.doc.chroma ?? base,
          points = profile.points
        if (!move && points.length >= 32) throw Error()
        const list = move
          ? points.map((q) => (q.id === move && !q.locked ? { ...q, ...p } : q))
          : [
              ...points,
              {
                ...p,
                id: crypto.randomUUID(),
                name: '#' + (points.length + 1),
                original: value,
                locked: false,
              },
            ]
        publish(tab, 'chromaPoints', { ...tab.doc, chroma: { ...profile, points: list } })
        if (move) {
          relocate('')
          ui({ placing: false })
        }
        fail(false)
      } catch {
        fail(true)
      }
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && (placing || arm)) {
        aim(false)
        ui({ placing: false })
        relocate('')
        e.stopImmediatePropagation()
      }
    }
    window.addEventListener('pointermove', track, true)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', track, true)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [tab, placing, move, arm])
  return (
    <aside
      className="bc bc-inspector"
      style={offset ? { left: offset.x, top: offset.y } : undefined}
    >
      <header
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest('button'))
            e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            setOffset({
              x: Math.max(0, Math.min(innerWidth - 320, e.clientX - 140)),
              y: Math.max(0, Math.min(innerHeight - 150, e.clientY - 16)),
            })
        }}
      >
        <b>CHROMA</b>
        <span>{txt.chromaInspect}</span>
        <button title={txt.cancel} onClick={() => ui({ inspector: false, placing: false })}>
          <X />
        </button>
      </header>
      <section>
        <div className="bc-line wrap">
          <Samples extra />
        </div>
        {p && c ? (
          <Info tab={tab} c={c} p={p} refColor={ref} />
        ) : (
          <small>
            {p
              ? t('No usable sample', '유효한 샘플 없음')
              : t('Move the cursor over the image', '이미지 위로 커서를 이동하세요')}
          </small>
        )}
        <div className="bc-line">
          <button
            aria-pressed={arm}
            onClick={() => {
              if (fixed) freeze(undefined)
              else {
                aim(!arm)
                ui({ placing: false })
              }
            }}
          >
            {fixed ? t('Resume', '재개') : t('Freeze', '고정')}
          </button>
          <button disabled={!c} onClick={() => compare(c)}>
            {t('Reference', '기준색')}
          </button>
          {ref && <small>{hex(ref)}</small>}
        </div>
        <div className="bc-line">
          <button
            aria-pressed={placing}
            onClick={() => {
              aim(false)
              relocate('')
              ui({ placing: !placing })
            }}
          >
            <Crosshair />
            {t('Color Sampler', '색상 샘플러')} {points.length}/32
          </button>
          <button
            disabled={!points.some((q) => !q.locked)}
            onClick={() => commit(points.filter((q) => q.locked))}
          >
            {t('Clear unlocked', '잠금 제외 삭제')}
          </button>
        </div>
        {(placing || arm) && (
          <small>{t('Click the image · Esc to stop', '이미지 클릭 · Esc로 종료')}</small>
        )}
        {failed && (
          <small role="alert">
            {t('Sample unavailable or limit reached', '샘플을 읽을 수 없거나 한도에 도달했습니다')}
          </small>
        )}
        {points.map((q, i) => {
          const value = measured[i]
          const patch = (v: Partial<Marker>) =>
            commit(points.map((a) => (q === a ? { ...a, ...v } : a)))
          return (
            <div key={q.id} className="bc-point">
              <div className="bc-line">
                <button
                  title={t('Rename', '이름 바꾸기')}
                  disabled={q.locked}
                  onClick={() => {
                    const name = prompt(t('Name', '이름'), q.name)?.trim().slice(0, 64)
                    if (name) patch({ name })
                  }}
                >
                  {i + 1} · {q.name}
                </button>
                <span>
                  {q.x},{q.y}
                </span>
                <button
                  title={t('Move', '이동')}
                  disabled={q.locked}
                  onClick={() => {
                    relocate(q.id)
                    ui({ placing: true })
                  }}
                >
                  <Move />
                </button>
                <button title={t('Lock', '잠금')} onClick={() => patch({ locked: !q.locked })}>
                  {q.locked ? <Lock /> : <Unlock />}
                </button>
                <button
                  title={t('Delete', '삭제')}
                  disabled={q.locked}
                  onClick={() => commit(points.filter((a) => q !== a))}
                >
                  <Trash2 />
                </button>
              </div>
              <button
                disabled={!value}
                onClick={() => {
                  if (value) freeze({ p: q, c: value })
                }}
              >
                {hex(q.original)} → {value ? hex(value) : '—'}{' '}
                {value && ' ΔE₀₀ ' + numberText(distance(q.original, value), 2)}
              </button>
              {value && (
                <small>
                  Lab {pretty(coords(value, 'lab'), 2)} · Y {numberText(luminance(value), 3)}
                </small>
              )}
            </div>
          )
        })}
        <Analysis key={tab.stateId} tab={tab} />
      </section>
    </aside>
  )
}

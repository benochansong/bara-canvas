import { useState, useEffect, useRef } from 'react'
import { type State, Num, Select, Flag, move } from './ui'
import { useT } from '../chroma/controls'
import { type Grade, effects, step, uid, matching, resetFilm } from '../../core/chroma/grade/model'
import { analyze, settings } from '../../core/chroma/grade/matching'
import { hex, fromHex } from '../../core/chroma/text'
import { external, currentInput } from '../../core/chroma/extract/source'
import { defaults } from '../../core/chroma/extract/settings'
import { thumbnail, useGrade } from '../../services/grading'
import { categories, looks } from '../../core/chroma/grade/looks'
import { proxy } from '../../core/chroma/grade/pipeline'
import { formats, serialize, deserialize } from '../../core/chroma/grade/files'
import { download } from '../harmony/Tools'
export function Film({ x }: { x: State }) {
  const { s, edit, u, ui } = x,
    f = s.film,
    t = useT(),
    [type, preset] = useState('Custom')
  return (
    <>
      <button onClick={() => edit((s) => (s.film = resetFilm()))}>
        {t('Reset effects', '효과 초기화')}
      </button>
      {effects.map(
        (k, j) =>
          (u.page === 7 ? j <= 9 : j > 9) && (
            <Num
              key={k}
              name={k}
              min={j === 10 || j === 11 ? -1 : 0}
              v={f.amount[j]!}
              on={(n) => edit((s) => (s.film.amount[j] = n))}
            />
          ),
      )}
      {u.page === 7 ? (
        <>
          <strong>{t('Film grain', '필름 입자')}</strong>
          <Select
            name="Grain"
            v={type}
            list={['Fine', 'Medium', 'Coarse', 'Vintage', 'High sensitivity', 'Custom']}
            on={(k) => {
              preset(k)
              const j = ['Fine', 'Medium', 'Coarse', 'Vintage', 'High sensitivity'].indexOf(k)
              if (j >= 0)
                edit((s) => {
                  const f = s.film
                  f.grainSize = [0.75, 1.5, 3, 2.5, 2][j]!
                  f.amount[7] = [0.1, 0.22, 0.35, 0.3, 0.5][j]!
                  f.color = j === 4 ? 0.55 : 0
                  f.softness = j === 3 ? 0.5 : 0.2
                })
            }}
          />
          {(['seed', 'grainSize', 'color', 'roughness', 'softness'] as const).map((k, j) => (
            <Num
              key={k}
              name={['Seed', 'Size', 'Color', 'Roughness', 'Softness'][j]!}
              v={f[k]}
              min={j === 1 ? 0.5 : 0}
              max={j === 0 ? 99999 : j === 1 ? 12 : 1}
              step={j === 0 ? 1 : 0.01}
              on={(n) => edit((s) => (s.film[k] = n))}
            />
          ))}
          {f.response.map((v, i) => (
            <Num
              key={i}
              name={['Shadows', 'Midtones', 'Highlights'][i]!}
              min={0}
              v={v}
              on={(n) => edit((s) => (s.film.response[i] = n))}
            />
          ))}
          {(['halation', 'bloom'] as const).map((k) => (
            <details key={k}>
              <summary>{k}</summary>
              {(['radius', 'threshold', 'knee', 'red', 'orange'] as const).map(
                (p, j) =>
                  !(k === 'bloom' && j > 2) && (
                    <Num
                      key={p}
                      name={['Radius', 'Threshold', 'Knee', 'Red', 'Orange'][j]!}
                      min={!j ? 0.1 : 0}
                      max={!j ? 64 : 1}
                      v={f[k][p]}
                      on={(n) => edit((s) => (s.film[k][p] = n))}
                    />
                  ),
              )}
              <div className="cg-row">
                <input
                  type="color"
                  aria-label={k + ' RGB'}
                  value={hex({ v: f[k].tint, a: 1 })}
                  onChange={(e) => edit((s) => (s.film[k].tint = fromHex(e.target.value).v))}
                />
                <Flag
                  name="Screen"
                  v={f[k].screen}
                  on={(b) => edit((s) => (s.film[k].screen = b))}
                />
              </div>
            </details>
          ))}
        </>
      ) : (
        <>
          <button onClick={() => ui({ tool: 'Vignette' })}>
            {t('Place vignette center', '비네팅 중심 지정')}
          </button>
          {(['x', 'y', 'rotation', 'midpoint', 'roundness', 'feather', 'protect'] as const).map(
            (k, j) => (
              <Num
                key={k}
                name={['X', 'Y', 'Rotation', 'Midpoint', 'Roundness', 'Feather', 'Protect'][j]!}
                min={j === 2 ? -180 : 0}
                max={j === 2 ? 180 : 1}
                v={f[k]}
                on={(n) => edit((s) => (s.film[k] = n))}
              />
            ),
          )}
        </>
      )}
    </>
  )
}
export function MatchPanel({ x }: { x: State }) {
  const t = useT(),
    { tab, edit, ui, s, refs, reference: v, gallery } = x,
    [id, select] = useState(tab.doc.activeLayerId),
    m = s.match
  function add(name: string, image: ImageData) {
    if (refs.length >= 24) throw Error('limit')
    gallery([...refs, { name, image, stats: analyze(image.data), favorite: false, group: '' }])
    ui({ reference: refs.length, mode: 'Reference' })
  }
  function change(p: Partial<NonNullable<typeof v>>) {
    gallery(refs.map((r) => (r === v ? { ...r, ...p } : r)))
  }
  return (
    <>
      <strong>
        {t('Local references', '로컬 참고 이미지')} · {refs.length}/24
      </strong>
      <input
        type="file"
        aria-label={t('Reference file', '참고 파일')}
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file)
            x.guard(async () =>
              add(file.name, thumbnail(await external(file, new AbortController().signal))),
            )
        }}
      />
      <div className="cg-row">
        <Select
          name="Layer"
          list={tab.doc.layers.map((l) => l.id)}
          labels={tab.doc.layers.map((l) => l.name)}
          v={id}
          on={select}
        />
        <button
          onClick={() =>
            x.guard(() =>
              add('Layer', thumbnail(currentInput(tab, 'Layer', defaults, undefined, id))),
            )
          }
        >
          ＋
        </button>
        <button onClick={() => x.guard(() => add('Source', x.image))}>
          {t('Current', '현재')}
        </button>
        <button
          disabled={!tab.doc.marquee?.active}
          onClick={() =>
            x.guard(() => add('Selection', thumbnail(currentInput(tab, 'Selection', defaults))))
          }
        >
          {t('Selection', '선택')}
        </button>
      </div>
      {v && (
        <>
          <Select
            name="Reference"
            list={refs.map((_, i) => String(i))}
            labels={refs.map((v) => (v.favorite ? '★ ' : '') + v.group + ' / ' + v.name)}
            v={String(x.u.reference)}
            on={(k) => ui({ reference: +k, mode: 'Reference' })}
          />
          <div className="cg-row">
            <Flag name="★" v={v.favorite} on={(favorite) => change({ favorite })} />
            <input
              aria-label={t('Group', '그룹')}
              value={v.group}
              onChange={(e) => change({ group: e.target.value })}
            />
            <button
              onClick={() => {
                gallery(refs.filter((r) => r !== v))
                ui({ reference: 0, mode: 'Graded' })
              }}
            >
              ×
            </button>
          </div>
          <div>
            {v.stats.palette.map((c, i) => (
              <i key={i} className="cg-ink" style={{ background: hex({ v: c, a: 1 }) }} />
            ))}
          </div>
          <small>
            Y′ {v.stats.luma.toFixed(3)} · C* {v.stats.chroma.toFixed(2)}
          </small>
          <button
            onClick={() => {
              edit((s) => (s.match = settings(x.stats, v.stats)))
              ui({ mode: 'Side by side' })
            }}
          >
            {t('Match reference', '참고 색감 적용')}
          </button>
        </>
      )}
      {m && (
        <>
          <Select
            name="Method"
            v={m.method}
            list={matching}
            on={(k) => edit((s) => (s.match!.method = k))}
          />
          {(['amount', 'light', 'color', 'contrast'] as const).map((k, i) => (
            <Num
              key={k}
              name={['Strength', 'Luminance', 'Color', 'Contrast'][i]!}
              min={0}
              reset={1}
              v={m[k]}
              on={(n) => edit((s) => (s.match![k] = n))}
            />
          ))}
          {(['protectDark', 'protectLight', 'neutral'] as const).map((k, i) => (
            <Flag
              key={k}
              name={
                [
                  t('Protect shadows', '암부 보호'),
                  t('Protect highlights', '명부 보호'),
                  t('Preserve neutral', '무채색 유지'),
                ][i]!
              }
              v={m[k]}
              on={(b) => edit((s) => (s.match![k] = b))}
            />
          ))}
          <button onClick={() => edit((s) => delete s.match)}>
            {t('Clear matching', '매칭 해제')}
          </button>
        </>
      )}
      <small>
        {t(
          'Matching stores statistics only. The gallery is temporary.',
          '매칭은 통계값만 저장합니다. 갤러리는 임시 보관됩니다.',
        )}
      </small>
    </>
  )
}
function Thumb({ x, g }: { x: State; g: Grade }) {
  const ref = useRef<HTMLCanvasElement>(null),
    image = x.image
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext('2d')!,
      c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    c.getContext('2d')!.putImageData(image, 0, 0)
    ctx.drawImage(c, 0, 0, 96, 62)
    c.width = 0
    const data = ctx.getImageData(0, 0, 96, 62)
    data.data.set(proxy(data.data, g, 96, 62, 96, 62))
    ctx.putImageData(data, 0, 0)
  }, [g, image])
  return <canvas width={96} height={62} ref={ref} />
}
export function Looks({ x }: { x: State }) {
  const t = useT(),
    [group, choose] = useState(categories.includes(x.g.category) ? x.g.category : categories[0]!)
  return (
    <>
      <Select name="Category" list={categories} v={group} on={choose} />
      <small>
        BARA · {looks.length} · {group === 'Silent Blade' ? 'Silent Blade Collection' : group}
      </small>
      <div className="cg-looks">
        {looks
          .filter((g) => g.category === group)
          .map((g) => (
            <button
              key={g.id}
              aria-pressed={x.g.name === g.name}
              title={g.description}
              onClick={() => x.load(g)}
            >
              <Thumb g={g} x={x} />
              {g.name}
            </button>
          ))}
      </div>
      <small>{x.g.description}</small>
      <Num
        name="Intensity"
        min={0}
        max={100}
        v={x.g.intensity * 100}
        step={1}
        reset={100}
        on={(v) => x.edit((_, g) => (g.intensity = v / 100))}
      />
      <small>
        {t(
          'Original looks. No measured stock calibration.',
          '독자 설계 룩입니다. 상용 필름 실측값은 사용하지 않습니다.',
        )}
      </small>
    </>
  )
}
export function Files({ x }: { x: State }) {
  const { g, edit, lib, save } = x,
    t = useT(),
    [format, choose] = useState<(typeof formats)[number]>('blook')
  return (
    <>
      <label>
        {t('Name', '이름')}
        <input
          value={g.name}
          maxLength={128}
          onChange={(e) => edit((_, g) => (g.name = e.target.value))}
        />
      </label>
      <label>
        {t('Notes', '메모')}
        <input
          value={g.notes}
          maxLength={2048}
          onChange={(e) => edit((_, g) => (g.notes = e.target.value))}
        />
      </label>
      <Select name="Format" list={formats} v={format} on={choose} />
      <button
        onClick={() =>
          x.guard(() =>
            download(
              'BARA.' + format,
              serialize(format, format === 'blookpack' ? [g, ...lib.items] : [g]),
            ),
          )
        }
      >
        {t('Export look', '룩 내보내기')} .{format}
      </button>
      <input
        type="file"
        aria-label={t('Import look', '룩 가져오기')}
        accept=".bgrade,.blook,.blookpack"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file)
            x.guard(async () => {
              if (file.size > 32 * 1024 ** 2) throw Error('size')
              const list = deserialize(await file.text())
              if (list.length > 1) await save(list.concat(lib.items))
              x.load(list[0]!)
            })
        }}
      />
      <strong>
        {t('User looks', '사용자 룩')} · {lib.items.length}
      </strong>
      <small>
        {t(
          'Saved separately from document history. Packs add all looks to this library.',
          '문서 이력과 별도로 저장합니다. 팩은 라이브러리에 모든 룩을 추가합니다.',
        )}
      </small>
      {lib.items.map((v, i) => (
        <div key={i} className="cg-row">
          <button onClick={() => x.load(v)}>{v.name}</button>
          <button onClick={() => x.guard(() => save(lib.items.filter((p) => p !== v)))}>×</button>
        </div>
      ))}
    </>
  )
}
export function Stack({ x }: { x: State }) {
  const { g, u, s, ui, edit, load } = x,
    t = useT(),
    i = u.index,
    buffer = useGrade((state) => state.buffer)
  function jump(index: number) {
    ui({ index, sec: 0, win: 0 })
  }
  function shift(delta: number) {
    edit((_, g) => move(g.stack, i, delta))
    jump(Math.max(0, Math.min(g.stack.length - 1, i + delta)))
  }
  function version(copy = false) {
    edit((_, g) => {
      const source = copy ? g.versions[u.version] : g
      if (source)
        g.versions.push({
          name: 'Version ' + (g.versions.length + 1),
          stack: structuredClone(source.stack),
          intensity: source.intensity,
          enabled: source.enabled,
          gamut: source.gamut,
          id: uid(),
        })
    })
    ui({ version: g.versions.length })
  }
  const ver = g.versions[u.version]
  return (
    <>
      <strong>
        {t('Grading stack', '보정 스택')} · {g.stack.length}
      </strong>
      {g.stack.map((v, j) => (
        <div key={v.id} className="cg-row">
          <input
            type="checkbox"
            checked={v.enabled}
            aria-label={v.name + ' ✓'}
            onChange={() => edit((_, g) => (g.stack[j]!.enabled = !v.enabled))}
          />
          <button aria-pressed={j === i} onClick={() => jump(j)}>
            {j + 1} {v.name}
          </button>
        </div>
      ))}
      <input
        value={s.name}
        maxLength={128}
        aria-label={t('Correction name', '보정 이름')}
        onChange={(e) => edit((s) => (s.name = e.target.value))}
      />
      <Num
        name="Opacity"
        v={s.opacity}
        min={0}
        reset={1}
        on={(n) => edit((s) => (s.opacity = n))}
      />
      <div className="cg-row">
        <button
          disabled={g.stack.length >= 16}
          onClick={() => {
            edit((_, g) => g.stack.push(step('Correction ' + (g.stack.length + 1))))
            jump(g.stack.length)
          }}
        >
          ＋
        </button>
        <button
          disabled={g.stack.length >= 16}
          onClick={() => {
            edit((s, g) => g.stack.push({ ...structuredClone(s), id: uid() }))
            jump(g.stack.length)
          }}
        >
          {t('Duplicate', '복제')}
        </button>
        <button onClick={() => shift(-1)}>↑</button>
        <button onClick={() => shift(1)}>↓</button>
        <button
          disabled={g.stack.length === 1}
          onClick={() => {
            edit((_, g) => g.stack.splice(i, 1))
            jump(0)
          }}
        >
          ×
        </button>
      </div>
      <div className="cg-row">
        <button onClick={() => useGrade.setState({ buffer: structuredClone(g) })}>
          {t('Copy', '복사')}
        </button>
        <button disabled={!buffer} onClick={() => buffer && load(buffer)}>
          {t('Paste', '붙여넣기')}
        </button>
        <button
          onClick={() => {
            edit((s, g) => (g.stack[i] = step(s.name)))
            jump(i)
          }}
        >
          {t('Reset step', '보정 초기화')}
        </button>
      </div>
      <strong>
        {t('Versions', '버전')} · {g.versions.length}
      </strong>
      <button disabled={g.versions.length >= 24} onClick={() => version()}>
        {t('Save version', '버전 저장')}
      </button>
      {ver && (
        <>
          <Select
            name="Version"
            v={String(u.version)}
            list={g.versions.map((_, i) => String(i))}
            labels={g.versions.map((v) => v.name)}
            on={(k) => ui({ version: +k, mode: 'Version' })}
          />
          <input
            aria-label={t('Version name', '버전 이름')}
            maxLength={128}
            value={ver.name}
            onChange={(e) => edit((_, g) => (g.versions[u.version]!.name = e.target.value))}
          />
          <div className="cg-row">
            <button onClick={() => ui({ mode: 'Version' })}>{t('Compare', '비교')}</button>
            <button
              onClick={() => {
                load({
                  ...g,
                  stack: ver.stack,
                  intensity: ver.intensity,
                  gamut: ver.gamut,
                  enabled: ver.enabled,
                  name: ver.stack[0]!.name,
                })
                ui({ mode: 'Graded' })
              }}
            >
              {t('Restore', '복원')}
            </button>
            <button disabled={g.versions.length >= 24} onClick={() => version(true)}>
              ＋
            </button>
            <button
              onClick={() => {
                edit((_, g) => g.versions.splice(u.version, 1))
                ui({ version: 0, mode: 'Graded' })
              }}
            >
              ×
            </button>
          </div>
        </>
      )}
    </>
  )
}

import { useState } from 'react'
import { type State, Num, Select, Flag, move } from './ui'
import { useT } from '../chroma/controls'
import {
  local,
  qualify,
  selection,
  shapes,
  windowAt,
  type Secondary,
  type Qualifier,
  type Window,
} from '../../core/chroma/grade/model'
import { CurvePanel } from './Curves'
import { hex } from '../../core/chroma/text'
export function Qualifiers({ x }: { x: State }) {
  const { u, ui, s, edit } = x,
    i = u.sec,
    p = s.secondary[i],
    t = useT(),
    [skin, protect] = useState(false)
  const q = skin ? s.skin.q : p?.q,
    win = p?.windows[u.win]
  const patch = (fn: (p: Secondary) => void) => edit((s) => fn(s.secondary[i]!))
  const adjust = (fn: (q: Qualifier) => void) =>
    edit((s) => fn(skin ? s.skin.q : s.secondary[i]!.q))
  const window = (fn: (o: Window) => void) => patch((p) => fn(p.windows[u.win]!))
  const add = () => {
    edit((s) => s.secondary.push(local()))
    ui({ sec: s.secondary.length, win: 0, tool: 'Qualifier', mask: 'Qualifier' })
    protect(false)
  }
  function shift(d: number) {
    const j = Math.max(0, Math.min(s.secondary.length - 1, i + d))
    edit((s) => move(s.secondary, i, d))
    ui({ sec: j, win: 0 })
  }
  return (
    <>
      <div className="cg-row">
        <button disabled={s.secondary.length === 16} onClick={add}>
          ＋ {t('Secondary', '부분 색보정')}
        </button>
        <button
          aria-pressed={skin}
          onClick={() => {
            protect(!skin)
            ui({ tool: skin ? 'Qualifier' : 'Skin', mask: skin ? 'Qualifier' : 'Skin' })
          }}
        >
          {t('Skin protection', '피부색 보호')}
        </button>
      </div>
      {skin ? (
        <>
          <small>
            {t(
              'Editable color candidates can also include clothing and backgrounds.',
              '색상 후보에 옷과 배경이 포함될 수 있습니다.',
            )}
          </small>
          {(['amount', 'hue', 'sat', 'light'] as const).map((k, j) => (
            <Num
              key={k}
              name={['Strength', 'Hue', 'Saturation', 'Luminance'][j]!}
              min={0}
              v={s.skin[k]}
              on={(n) => edit((s) => (s.skin[k] = n))}
            />
          ))}
        </>
      ) : (
        p && (
          <>
            <div className="cg-row">
              <Select
                name="Secondary"
                v={String(i)}
                list={s.secondary.map((_, i) => String(i))}
                labels={s.secondary.map((p, i) => i + 1 + ' ' + p.name)}
                on={(k) => ui({ sec: +k, win: 0 })}
              />
              <button onClick={() => shift(-1)}>↑</button>
              <button onClick={() => shift(1)}>↓</button>
              <button
                onClick={() => {
                  edit((s) => s.secondary.splice(i, 1))
                  ui({ sec: 0, win: 0, mode: 'Graded' })
                }}
              >
                ×
              </button>
              <Flag name="Enabled" v={p.enabled} on={(b) => patch((p) => (p.enabled = b))} />
            </div>
          </>
        )
      )}
      {q && (
        <>
          <div className="cg-row">
            <Select
              name="Method"
              list={selection}
              v={q.mode}
              on={(k) => adjust((q) => (q.mode = k))}
            />
            <button
              onClick={() =>
                ui({
                  mode: u.mode === 'Matte' ? 'Graded' : 'Matte',
                  mask: skin ? 'Skin' : 'Qualifier',
                })
              }
            >
              {t('View matte', '매트 보기')}
            </button>
            <button onClick={() => adjust((q) => Object.assign(q, qualify()))}>
              {t('Reset', '초기화')}
            </button>
          </div>
          <div className="cg-row">
            {(skin
              ? (['Skin'] as const)
              : (['Qualifier', 'Add sample', 'Subtract sample'] as const)
            ).map((k) => (
              <button key={k} aria-pressed={u.tool === k} onClick={() => ui({ tool: k })}>
                {k === 'Add sample' ? '+' : k === 'Subtract sample' ? '−' : t('Pick', '선택')}
              </button>
            ))}
            {(['add', 'subtract'] as const).map((k) =>
              q[k].map((v, j) => (
                <button
                  key={k + j}
                  style={{ borderColor: hex({ v, a: 1 }) }}
                  onClick={() => adjust((q) => q[k].splice(j, 1))}
                >
                  {k === 'add' ? '+' : '−'} ×
                </button>
              )),
            )}
          </div>
          {q.mode === 'HSL' ? (
            <>
              {(['hue', 'sat', 'light'] as const).map((k, j) => (
                <details key={k} open={j === 0}>
                  <summary>
                    {['Hue', 'Sat', 'Luma'][j]} · {q[k][0].toFixed(2)} – {q[k][1].toFixed(2)}
                  </summary>
                  {q[k].map((n, m) => (
                    <Num
                      key={m}
                      name={
                        j === 0
                          ? ['HueMin', 'HueMax', 'HueSoft'][m]!
                          : ['Min', 'Max', 'Low', 'High'][m]!
                      }
                      min={0}
                      max={j ? 1 : 360}
                      step={j ? 0.01 : 1}
                      v={n}
                      on={(n) => adjust((q) => (q[k][m] = n))}
                    />
                  ))}
                </details>
              ))}
            </>
          ) : (
            <Num
              name="Tolerance"
              v={q.tolerance}
              min={0}
              max={q.mode === 'RGB' ? 442 : 120}
              on={(n) => adjust((q) => (q.tolerance = n))}
            />
          )}
          <details>
            <summary>{t('Matte refinement', '매트 다듬기')}</summary>
            <Flag
              name={t('Invert', '반전')}
              v={q.invert}
              on={(b) => adjust((q) => (q.invert = b))}
            />
            {(
              [
                'black',
                'white',
                'denoise',
                'blur',
                'feather',
                'expand',
                'softness',
                'strength',
              ] as const
            ).map((k, j) => (
              <Num
                key={k}
                name={
                  [
                    'Black',
                    'White',
                    'Denoise',
                    'Blur',
                    'Feather',
                    'Expand',
                    'Softness',
                    'Strength',
                  ][j]!
                }
                v={q[k]}
                min={k === 'expand' ? -12 : 0}
                max={[1, 1, 6, 24, 12, 12, 1, 1][j]}
                on={(n) => adjust((q) => (q[k] = n))}
              />
            ))}
          </details>
        </>
      )}
      {!skin && p && (
        <>
          <details open>
            <summary>
              {t('Power windows', '부분 보정 영역')} · {p.windows.length}
            </summary>
            <div className="cg-row">
              <button
                disabled={p.windows.length >= 12}
                onClick={() => {
                  patch((p) => p.windows.push(windowAt()))
                  ui({ win: p.windows.length, tool: 'Window' })
                }}
              >
                ＋ {t('Window', '영역')}
              </button>
              {win && (
                <>
                  <Select
                    name="Window"
                    v={String(u.win)}
                    list={p.windows.map((_, j) => String(j))}
                    labels={p.windows.map((v, i) => i + 1 + ' ' + v.type)}
                    on={(k) => ui({ win: +k, tool: 'Window' })}
                  />
                  <button
                    onClick={() => {
                      patch((p) => p.windows.splice(u.win, 1))
                      ui({ win: 0 })
                    }}
                  >
                    ×
                  </button>
                </>
              )}
            </div>
            {win && (
              <>
                <div className="cg-row">
                  <Select
                    name="Type"
                    v={win.type}
                    list={shapes}
                    on={(k) => window((w) => (w.type = k))}
                  />
                  <Select
                    name="Mode"
                    v={win.mode}
                    list={['Add', 'Subtract', 'Intersect']}
                    on={(k) => window((w) => (w.mode = k))}
                  />
                  <Flag
                    name={t('Invert', '반전')}
                    v={win.invert}
                    on={(b) => window((w) => (w.invert = b))}
                  />
                </div>
                {(['x', 'y', 'w', 'h', 'angle', 'opacity', 'feather'] as const).map((k, j) => (
                  <Num
                    key={k}
                    name={['X', 'Y', 'Width', 'Height', 'Rotation', 'Opacity', 'Feather'][j]!}
                    min={j === 4 ? -180 : j === 2 || j === 3 ? 0.01 : 0}
                    max={j === 4 ? 180 : j === 2 || j === 3 ? 2 : 1}
                    v={win[k]}
                    on={(n) => window((w) => (w[k] = n))}
                  />
                ))}
                {['Polygon', 'Bezier'].includes(win.type) &&
                  win.points.map((p, i) => (
                    <div key={i}>
                      <Num
                        name={'X ' + i}
                        min={0}
                        v={p.x}
                        on={(n) => window((w) => (w.points[i]!.x = n))}
                      />
                      <Num
                        name={'Y ' + i}
                        min={0}
                        v={p.y}
                        on={(n) => window((w) => (w.points[i]!.y = n))}
                      />
                    </div>
                  ))}
              </>
            )}
          </details>
          <strong>{t('Secondary correction', '부분 색보정')}</strong>
          {(
            [
              'opacity',
              'exposure',
              'contrast',
              'lift',
              'gamma',
              'gain',
              'hue',
              'sat',
              'temperature',
              'tint',
            ] as const
          ).map((k, j) => (
            <Num
              key={k}
              name={
                [
                  'Opacity',
                  'Exposure',
                  'Contrast',
                  'Lift',
                  'Gamma',
                  'Gain',
                  'Hue',
                  'Saturation',
                  'Temperature',
                  'Tint',
                ][j]!
              }
              min={[0, -10, -1, -1, 0.05, 0, -180, -1, -1, -1][j]}
              max={[1, 10, 1, 1, 4, 4, 180, 1, 1, 1][j]}
              reset={j === 0 || j === 4 || j === 5 ? 1 : 0}
              v={p[k]}
              on={(n) => patch((p) => (p[k] = n))}
            />
          ))}
          <details>
            <summary>{t('Local curve', '부분 곡선')}</summary>
            <CurvePanel x={x} secondary />
          </details>
        </>
      )}
    </>
  )
}

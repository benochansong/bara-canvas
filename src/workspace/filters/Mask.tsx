import { useRef } from 'react'
import type { Filter, Stack } from '../../engines/filters/model'
import { useText } from '../../i18n'
import { selectedMask } from '../../services/filters'
import { build, tile } from '../../engines/selection/mask'
import { localMask, vector, localVector } from '../../engines/filters/masks'
import { createVector, operations, mapVector, world } from '../../engines/vector/model'
import { translate, inverse, mul, matrix, scale } from '../../engines/transform/matrix'
import { surface } from '../../engines/blend/renderer'
import { luma } from '../../engines/adjust/color'
import { notice } from '../../services/lifecycle'
import type { Sheet, Tool } from './state'
import { Numeric } from './Controls'

export type MaskUI = {
  scope: 'one' | 'stack' | 'vector'
  tool: Tool
  value: number
  radius: number
}
export const initialMask: MaskUI = { scope: 'one', tool: 'sfHand', value: 0, radius: 27 }
export function MaskPanel({
  sheet: { tab, l },
  s,
  f,
  update,
  updateFilter,
  ui,
  settings,
  load,
}: {
  sheet: Sheet
  s: Stack
  f?: Filter
  update: (s: Stack) => void
  updateFilter: (v: Filter) => void
  ui: MaskUI
  settings: (v: Partial<MaskUI>) => void
  load: () => void
}) {
  const t = useText(),
    sel = tab.doc.marquee?.active,
    m = ui.scope === 'stack' ? s.mask : f?.mask,
    v = s.vector
  const put = (mask?: Stack['mask']) => {
    if (ui.scope === 'stack') update({ ...s, mask })
    else if (f) updateFilter({ ...f, mask })
  }
  const setVector = (vector?: Stack['vector']) => update({ ...s, vector })
  const x = ui.scope === 'vector' ? v : m
  const change = (
    delta: Partial<Pick<NonNullable<typeof x>, 'density' | 'feather' | 'enabled' | 'inverted'>>,
  ) => {
    if (ui.scope === 'vector') {
      if (v) setVector({ ...v, ...delta, revision: v.revision + 1 })
    } else if (m) put({ ...m, ...delta })
  }
  function pick(select: boolean, invert: boolean) {
    const mask = select ? selectedMask(tab, l, sel) : localMask(build(l, invert ? 0 : 255))
    if (mask) put({ ...mask, inverted: select && invert })
  }
  return (
    <section>
      <h4>{t.sfMaskEdit}</h4>
      <select
        aria-label={t.sfMaskEdit}
        value={ui.scope}
        onChange={(e) => settings({ scope: e.target.value as MaskUI['scope'], tool: 'sfHand' })}
      >
        <option value="one" disabled={!f}>
          {t.sfmask}
        </option>
        <option value="stack">{t.sfStackMask}</option>
        <option value="vector">{t.sfVector}</option>
      </select>
      {ui.scope === 'vector' ? (
        <>
          <div className="sf-grid">
            <button
              onClick={() => {
                setVector(vector(l, false))
                settings({ tool: 'sfVector' })
              }}
            >
              {t.sfsquare}
            </button>
            <button
              onClick={() => {
                setVector(vector(l, true))
                settings({ tool: 'sfVector' })
              }}
            >
              {t.sfcircle}
            </button>
            <button
              disabled={!tab.doc.vectors?.work}
              onClick={() => {
                if (tab.doc.vectors?.work)
                  setVector(localVector(createVector(l, tab.doc.vectors.work)))
              }}
            >
              {t.sfPath}
            </button>
            <button
              disabled={!l.vectorMask}
              onClick={() => {
                if (l.vectorMask)
                  setVector(
                    localVector({
                      ...l.vectorMask,
                      transform: mul(inverse(matrix(l)), world(l, l.vectorMask)),
                    }),
                  )
              }}
            >
              {t.sfFromVector}
            </button>
            <button
              onClick={() => settings({ tool: 'sfVector' })}
              aria-pressed={ui.tool === 'sfVector'}
            >
              {t.sfPen}
            </button>
            {v && (
              <button
                onClick={() =>
                  setVector({ ...v, path: { ...v.path, parts: v.path.parts.slice(0, -1) } })
                }
              >
                {t.sfRemovePath}
              </button>
            )}
          </div>
          {v && (
            <>
              <label>
                {t.sfOperation}
                <select
                  value={v.path.parts.at(-1)?.op ?? 'wind'}
                  onChange={(e) =>
                    setVector({
                      ...v,
                      path: {
                        ...v.path,
                        parts: v.path.parts.map((part, i, a) =>
                          i === a.length - 1
                            ? { ...part, op: e.target.value as typeof part.op }
                            : part,
                        ),
                      },
                    })
                  }
                >
                  {operations.map((op) => (
                    <option key={op} value={op}>
                      {t[`sf${op}`]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sf-grid">
                <button
                  onClick={() => {
                    setVector({
                      ...v,
                      path: {
                        ...v.path,
                        parts: [
                          ...v.path.parts.slice(0, -1),
                          ...v.path.parts
                            .slice(-1)
                            .map((a) => ({ ...a, closed: a.anchors.length >= 3 })),
                        ],
                      },
                    })
                    settings({ tool: 'sfVector' })
                  }}
                >
                  {t.sfClosePath}
                </button>
                <button onClick={() => setVector(mapVector(v, translate(10, 0)))}>X +10</button>
                <button onClick={() => setVector(mapVector(v, translate(-10, 0)))}>X −10</button>
                <button onClick={() => setVector(mapVector(v, scale(1.1)))}>× 1.1</button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className="sf-grid">
            <button onClick={() => pick(false, false)}>{t.sfReveal}</button>
            <button onClick={() => pick(false, true)}>{t.sfHide}</button>
            <button disabled={!sel} onClick={() => pick(true, false)}>
              {t.sfSelection}
            </button>
            <button disabled={!sel} onClick={() => pick(true, true)}>
              {t.sfHideSelection}
            </button>
            {(['sfPaint', 'sfGradient'] as const).map((tool) => (
              <button key={tool} aria-pressed={ui.tool === tool} onClick={() => settings({ tool })}>
                {t[tool]}
              </button>
            ))}
          </div>
          <Numeric
            title={t.sfValue}
            min={0}
            max={255}
            value={ui.value}
            change={(value) => settings({ value })}
          />
          {ui.tool === 'sfPaint' && (
            <Numeric
              title={t.sfbrush}
              min={1}
              max={600}
              value={ui.radius}
              change={(radius) => settings({ radius })}
            />
          )}
        </>
      )}
      {x && (
        <>
          <Numeric
            title={t.ajDensity}
            min={0}
            max={100}
            value={x.density * 100}
            change={(n) => change({ density: n / 100 })}
          />
          <Numeric
            title={t.sfFeather}
            min={0}
            max={1000}
            value={x.feather}
            change={(n) => change({ feather: n })}
          />
          <div className="sf-grid">
            <button aria-pressed={x.inverted} onClick={() => change({ inverted: !x.inverted })}>
              {t.sfinvert}
            </button>
            <button onClick={() => change({ enabled: x.enabled === false })}>
              {x.enabled === false ? t.sfEnable : t.sfDisable}
            </button>
            <button
              onClick={() => {
                if (ui.scope === 'vector') setVector()
                else put()
                settings({ tool: 'sfHand' })
              }}
            >
              {t.ajRemove}
            </button>
            <button onClick={load}>{t.sfLoad}</button>
          </div>
        </>
      )}
      <p>{t.sfMaskHint}</p>
    </section>
  )
}
export function Depth({
  sheet: { tab, l },
  f,
  update,
}: {
  sheet: Sheet
  f: Filter
  update: (v: Filter) => void
}) {
  const t = useText(),
    input = useRef<HTMLInputElement>(null)
  async function read(file: File) {
    const g = surface(l.width, l.height)
    try {
      if (file.size > 64 * 1024 ** 2) throw Error()
      const image = await createImageBitmap(file)
      g.drawImage(image, 0, 0, l.width, l.height)
      image.close()
      const d = g.getImageData(0, 0, l.width, l.height).data
      const pixels = build(l, 0, (_, x, y, w, h) =>
        tile(x, y, w, h, (u, v) => {
          const i = (v * l.width + u) * 4
          return Math.round((luma(d[i]!, d[i + 1]!, d[i + 2]!) * d[i + 3]!) / 255)
        }),
      )
      update({ ...f, depthMap: localMask(pixels) })
    } catch {
      notice(t.sfError)
    } finally {
      g.canvas.width = 0
    }
  }
  return (
    <section>
      <p>{t.sfDepthHint}</p>
      <select
        aria-label={t.sfDepthSaved}
        value=""
        onChange={(e) => {
          const m = tab.doc.marquee?.saved.find((v) => v.id === e.target.value)
          if (m) update({ ...f, depthMap: selectedMask(tab, l, m.mask) })
        }}
      >
        <option disabled value="">
          {t.sfDepthSaved}
        </option>
        {tab.doc.marquee?.saved.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        ref={input}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void read(file)
          e.target.value = ''
        }}
      />
      <button onClick={() => input.current?.click()}>
        {f.depthMap ? '✓ ' : ''}
        {t.sfDepthOpen}
      </button>
    </section>
  )
}

import { useEffect, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { useText } from '../../../i18n'
import { LayerTree } from '../../../core/layer/tree'
import type { Layer } from '../../../core/layer/model'
import type { Action } from '../../../core/commands/layers'
import { modes } from '../../../core/layer/blend'
import {
  appearance,
  defaults,
  channels,
  sides,
  full,
  type Appearance,
  type Blending,
  type CoverageView,
} from '../../../engines/blend/settings'
import {
  initialPresets,
  customPreset,
  rememberMode,
  savePrefs,
  useBlendPrefs,
} from '../../../engines/blend/presets'
import { setBlending, access } from '../../../services/advanced'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import type { MenuItem } from '../../menus/MenuBar'
import { attempt } from '../layers/Effects'
import { BlendRange } from './Range'
import { ModeList, clearBlend, chooseMode } from './Selector'
type Sheet = 'options' | 'save' | 'load' | 'coverage'
type View = CoverageView | 'original' | 'finalBlend'
function Presets({
  value,
  load,
  creating,
}: {
  value: Appearance
  load: (a: Appearance) => void
  creating: boolean
}) {
  const { presets, overrides, error } = useBlendPrefs(),
    t = useText()
  const factory = initialPresets((k) => t[k])
  const [id, select] = useState(creating ? '' : factory[0]!.id)
  const [name, title] = useState(''),
    [description, describe] = useState(''),
    [saved, mark] = useState(false)
  const custom = presets.find((p) => p.id === id),
    entry = custom ?? factory.find((p) => p.id === id)
  const data = entry && (overrides[id] ?? entry.value)
  function pick(id: string) {
    select(id)
    const p = presets.find((v) => v.id === id)
    title(p?.name ?? '')
    describe(p?.description ?? '')
    mark(false)
  }
  function save(duplicate = false, rename = false) {
    if (entry && !custom && !duplicate && !name.trim()) {
      mark(savePrefs({ overrides: { ...overrides, [id]: value } }))
      return
    }
    const label = duplicate ? (entry?.name ?? name).slice(0, 94) + ' (2)' : name
    if (!label.trim()) return
    const record = customPreset(
      label,
      description,
      duplicate || rename ? data! : value,
      duplicate ? undefined : custom?.id,
    )
    if (savePrefs({ presets: [...presets.filter((v) => v.id !== record.id), record] })) {
      pick(record.id)
      mark(true)
    }
  }
  return (
    <section className="blend-presets">
      <div className="blend-line">
        <select aria-label={t.blendPresets} value={id} onChange={(e) => pick(e.target.value)}>
          <option value="">{t.newBlend}</option>
          {[...factory, ...presets].map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button type="button" disabled={!data} onClick={() => load(structuredClone(data!))}>
          {t.loadBlend}
        </button>
      </div>
      <div className="blend-line">
        <input
          placeholder={t.presetTitle}
          aria-label={t.presetTitle}
          value={name}
          maxLength={100}
          onChange={(e) => {
            title(e.target.value)
            mark(false)
          }}
        />
        <input
          placeholder={t.presetDetails}
          aria-label={t.presetDetails}
          value={description}
          maxLength={256}
          onChange={(e) => describe(e.target.value)}
        />
      </div>
      <div className="blend-line blend-actions">
        <button
          type="button"
          disabled={!name.trim() && (!entry || !!custom)}
          onClick={() => save()}
        >
          {t.savePreset}
        </button>
        <button type="button" disabled={!entry} onClick={() => save(true)}>
          {t.duplicateBlend}
        </button>
        <button type="button" disabled={!custom || !name.trim()} onClick={() => save(false, true)}>
          {t.renameBlend}
        </button>
        <button
          type="button"
          disabled={!custom}
          onClick={() => {
            if (savePrefs({ presets: presets.filter((p) => p.id !== id) })) pick('')
          }}
        >
          {t.deleteBlend}
        </button>
        <button type="button" onClick={() => mark(savePrefs({ overrides: {} }))}>
          {t.resetBuiltins}
        </button>
      </div>
      {error ? (
        <p role="alert">{t.blendStoreError}</p>
      ) : saved ? (
        <small role="status">{t.blendSaved}</small>
      ) : null}
    </section>
  )
}
function resetIf(a: Appearance) {
  const b = defaults('')
  return { ...a, blending: { ...b, rgb: a.blending.rgb, seed: a.blending.seed } }
}
function BlendDialog({
  tab,
  l,
  sheet,
  close,
}: {
  tab: Tab
  l: Layer
  sheet: Sheet
  close: () => void
}) {
  const t = useText(),
    [a, set] = useState(() => appearance(l)),
    b = a.blending,
    c = b.selected
  const [left, flip] = useState(false),
    [live, enable] = useState(useBlendPrefs.getState().live)
  const [view, inspect] = useState<View>(sheet === 'coverage' ? 'combinedCoverage' : 'finalBlend')
  const [action, record] = useState<Action>(),
    [open, toggle] = useState(sheet === 'load' || sheet === 'save')
  const { session } = tab,
    id = l.id
  useEffect(() => {
    if (view === 'original' || (!live && view === 'finalBlend')) {
      clearBlend(session)
      return
    }
    const raf = requestAnimationFrame(() =>
      useWorkspace.getState().patch(session, (v) => ({
        ...v,
        blendDraft: { ids: [id], patch: a, view: view === 'finalBlend' ? undefined : view },
      })),
    )
    return () => cancelAnimationFrame(raf)
  }, [session, id, a, view, live])
  useEffect(() => () => clearBlend(session), [session])
  function update(patch: Partial<Appearance>, key: Action) {
    set({ ...a, ...patch })
    record((last) => (!last || last === key ? key : 'advancedBlend'))
  }
  function change(patch: Partial<Blending>, key: Action) {
    update({ blending: { ...b, ...patch } }, key)
  }
  function submit() {
    const key = l.type === 'group' ? 'updateGroupBlend' : (action ?? 'advancedBlend')
    if (attempt(() => setBlending(tab, key, () => a))) {
      rememberMode(a.blendMode)
      close()
    }
  }
  return (
    <Dialog
      title={t.blendingOptions}
      className={'blend-sheet ' + (left ? 'side-left' : '')}
      dismiss={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            !e.nativeEvent.isComposing &&
            !(e.target instanceof HTMLButtonElement)
          ) {
            e.preventDefault()
            submit()
          }
        }}
      >
        <div className="blend-line blend-preview">
          <button
            type="button"
            title={t.moveSheet}
            aria-label={t.moveSheet}
            onClick={() => flip(!left)}
          >
            <ArrowLeftRight />
          </button>
          <label>
            <input
              type="checkbox"
              checked={live}
              onChange={(e) => {
                enable(e.target.checked)
                inspect('finalBlend')
              }}
            />
            {t.liveBlend}
          </label>
          <select
            aria-label={t.coveragePreview}
            value={view}
            onChange={(e) => inspect(e.target.value as View)}
          >
            {(
              [
                'original',
                'finalBlend',
                'sourceCoverage',
                'backCoverage',
                'combinedCoverage',
              ] as const
            ).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="blend-body">
          <div className="blend-line blend-main">
            <label>
              {t.blend}
              <select
                value={a.blendMode}
                onChange={(e) =>
                  update({ blendMode: e.target.value as Appearance['blendMode'] }, 'blendMode')
                }
              >
                <ModeList />
              </select>
            </label>
            {(['opacity', 'fillOpacity'] as const).map((k) => (
              <label key={k}>
                {t[k === 'opacity' ? 'opacity' : 'blendFill']} %
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={+(100 * a[k]).toFixed(3)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) =>
                    update({ [k]: Math.max(0, Math.min(100, Number(e.target.value))) / 100 }, k)
                  }
                />
              </label>
            ))}
          </div>
          {a.blendMode === 'dissolve' && (
            <div className="blend-line">
              <label>
                {t.seedBlend}
                <input
                  type="number"
                  min="0"
                  max="4294967295"
                  value={b.seed}
                  onChange={(e) =>
                    change(
                      {
                        seed: Math.min(4294967295, Math.max(0, Math.round(Number(e.target.value)))),
                      },
                      'changeSeed',
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  change({ seed: crypto.getRandomValues(new Uint32Array(1))[0]! }, 'changeSeed')
                }
              >
                {t.changeSeed}
              </button>
            </div>
          )}
          <div className="blend-line blend-rgb">
            <strong>{t.rgbBlend}</strong>
            {b.rgb.map((v, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={v}
                  onChange={() => {
                    const rgb: Blending['rgb'] = [...b.rgb]
                    rgb[i] = !v
                    change({ rgb }, 'toggleBlendChannel')
                  }}
                />
                {t[channels[i + 1]!]}
              </label>
            ))}
          </div>
          <div className="blend-line blend-condition">
            <label>
              <input
                type="checkbox"
                checked={b.enabled}
                onChange={() => change({ enabled: !b.enabled }, 'changeBlendIf')}
              />
              {t.blendIf}
            </label>
            <select
              aria-label={t.chooseRamp}
              value={c}
              onChange={(e) =>
                change({ selected: e.target.value as Blending['selected'] }, 'changeBlendChannel')
              }
            >
              {channels.map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
            <select
              aria-label={t.blendTransition}
              value={b.transition}
              onChange={(e) =>
                change({ transition: e.target.value as Blending['transition'] }, 'changeBlendIf')
              }
            >
              <option value="linear">{t.linearRamp}</option>
              <option value="smoothstep">{t.smoothstep}</option>
            </select>
            <button
              type="button"
              onClick={() =>
                change(
                  {
                    thisLayer: { ...b.thisLayer, [c]: full() },
                    underlying: { ...b.underlying, [c]: full() },
                  },
                  'resetRange',
                )
              }
            >
              {t.resetChannel}
            </button>
          </div>
          {sides.map((side) => (
            <BlendRange
              key={side}
              channel={c}
              side={side}
              value={b[side][c]}
              on={(r, key) => change({ enabled: true, [side]: { ...b[side], [c]: r } }, key)}
            />
          ))}
          <small>{t.rangeHint}</small>
          <div className="blend-line blend-tools">
            <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
              {open ? '▾' : '▸'} {t.blendPresets}
            </button>
            <button type="button" onClick={() => update(resetIf(a), 'resetRange')}>
              {t.resetBlendIf}
            </button>
          </div>
          {open && (
            <Presets
              value={a}
              creating={sheet === 'save'}
              load={(next) => update(next, 'applyBlendPreset')}
            />
          )}
        </div>
        <footer>
          <button
            type="button"
            title={t.resetBlending}
            onClick={() =>
              update(
                { blendMode: 'normal', opacity: 1, fillOpacity: 1, blending: defaults(id) },
                'resetBlending',
              )
            }
          >
            {t.blendReset}
          </button>
          <button type="button" onClick={close}>
            {t.cancel}
          </button>
          <button className="primary">{t.commitBlend}</button>
        </footer>
      </form>
    </Dialog>
  )
}
export function useBlending(tab: Tab | undefined) {
  const [sheet, open] = useState<Sheet>(),
    live = useBlendPrefs((s) => s.live)
  const tree = tab && new LayerTree(tab.doc.layers),
    roots = tree?.roots(tab!.selected) ?? [],
    l = roots[0]
  const off = !l || roots.some((n) => !access(tab!, tree!, n).blendMode),
    one = off || roots.length !== 1
  const next = (n: number) =>
    chooseMode(tab!, modes[(modes.indexOf(l!.blendMode) + n + modes.length) % modes.length]!)
  const menu: MenuItem[] = [
    {
      key: 'blendingOptions',
      run: () => open('options'),
      disabled: one,
      hint: one ? (off ? 'blendUnavailable' : 'singleBlend') : undefined,
    },
    { key: 'nextBlend', shortcut: 'Shift++', run: () => next(1), disabled: off },
    { key: 'previousBlend', shortcut: 'Shift+-', run: () => next(-1), disabled: off },
    { key: 'resetMode', run: () => chooseMode(tab!, 'normal'), disabled: off },
    { key: 'liveBlend', run: () => savePrefs({ live: !live }), checked: live },
    {
      key: 'toggleBlendIf',
      run: () =>
        attempt(() =>
          setBlending(tab!, 'changeBlendIf', (a) => ({
            ...a,
            blending: { ...a.blending, enabled: !a.blending.enabled },
          })),
        ),
      disabled: off,
      checked: l?.blending?.enabled,
    },
    {
      key: 'resetBlendIf',
      run: () => attempt(() => setBlending(tab!, 'resetRange', resetIf)),
      disabled: off,
    },
    { key: 'coveragePreview', run: () => open('coverage'), disabled: one },
    { key: 'saveBlendPreset', run: () => open('save'), disabled: one },
    { key: 'applyBlendPreset', run: () => open('load'), disabled: one },
  ]
  for (const m of menu.slice(1)) m.section = 'blendTools'
  return {
    menu,
    dialog:
      tab && l && sheet ? (
        <BlendDialog
          key={tab.session + l.id}
          tab={tab}
          l={l}
          sheet={sheet}
          close={() => open(undefined)}
        />
      ) : null,
  }
}

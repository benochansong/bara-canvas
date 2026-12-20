import { blendStats, nativeCount, operation, releaseBlends } from '../../../engines/blend/renderer'
import { modes } from '../../../core/layer/blend'
import { blendingSchema } from '../../../engines/blend/settings'
import { clipStats } from '../../../engines/render/clipping'
import { linkStats } from '../../../engines/transform/selection'
import { Chains } from '../../../core/layer/clipping'
import { useSyncExternalStore } from 'react'
import { diagnostics } from '../../../engines/render/diagnostics'
import { cache } from '../../../engines/render/cache'
import { useState } from 'react'
import {
  Eye,
  EyeOff,
  RotateCcw,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  GripVertical,
} from 'lucide-react'
import { LayerTree } from '../../../core/layer/tree'
import { Dependencies } from '../../../core/layer/dependencies'
import { editEffects, minimum, effectTypes, type EffectEdit } from '../../../core/layer/effects'
import type { Layer } from '../../../core/layer/model'
import { effectStats } from '../../../engines/render/effects'
import { layerRegions } from '../../../engines/render/regions'
import { resources, imageIds } from '../../../services/resources'
import { useText, type TextKey } from '../../../i18n'
import { access, effect, preview, togglePass } from '../../../services/advanced'
import { notice, errorMessage } from '../../../services/lifecycle'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import { perform } from './actions'
export function attempt(fn: () => void) {
  try {
    fn()
    return true
  } catch (e) {
    notice(errorMessage(e, 'layerError'))
    return false
  }
}
type Props = { tab: Tab; l: Layer }
export function Fill({
  tab,
  targets,
  disabled,
}: {
  tab: Tab
  targets: Layer[]
  disabled: boolean
}) {
  const t = useText(),
    value = targets[0]?.fillOpacity ?? 1,
    mixed = targets.some((l) => l.fillOpacity !== value)
  const n = Math.round((tab.previewFill ?? value) * 100)
  function finish() {
    const fillOpacity = useWorkspace
      .getState()
      .tabs.find((v) => v.session === tab.session)?.previewFill
    if (fillOpacity === undefined) return
    preview(tab, { previewFill: undefined })
    perform({ kind: 'attributes', values: { fillOpacity } })
  }
  const cancel = () => preview(tab, { previewFill: undefined })
  return (
    <div className="fill-strip">
      <label>{t.fillOpacity}</label>
      <input
        type="range"
        min={0}
        max={100}
        disabled={disabled}
        value={n}
        aria-label={t.fillOpacity + ' %'}
        onChange={(e) => preview(tab, { previewFill: e.target.valueAsNumber / 100 })}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancel()
        }}
        onKeyUp={(e) => {
          if (e.key !== 'Escape') finish()
        }}
      />
      <input
        type="number"
        min={0}
        max={100}
        disabled={disabled}
        placeholder="—"
        aria-label={t.fillOpacity}
        title={mixed ? t.mixed : t.fillOpacity}
        key={tab.selected.join() + value + mixed}
        defaultValue={mixed ? '' : n}
        onChange={(e) =>
          preview(tab, {
            previewFill:
              e.target.validity.valid && e.target.value !== ''
                ? e.target.valueAsNumber / 100
                : undefined,
          })
        }
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            cancel()
            e.currentTarget.blur()
          } else if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          finish()
          e.target.value = mixed ? '' : String(Math.round(value * 100))
        }}
      />
      %
    </div>
  )
}
export function Effects({ tab, l }: Props) {
  const t = useText(),
    [open, set] = useState(''),
    [context, more] = useState('')
  const editable =
    tab.selected.length === 1 &&
    tab.selected.includes(l.id) &&
    access(tab, new LayerTree(tab.doc.layers), l).effects
  const stack = l.effects ?? [],
    draft = tab.fxDraft?.layerId === l.id ? tab.fxDraft.stack : stack
  const id = stack.find((e) => e.id === open)?.id ?? stack.at(-1)?.id
  const active = draft.find((e) => e.id === id)
  const run = (edit: EffectEdit) =>
    attempt(() => {
      effect(tab, edit)
      more('')
    })
  function change(amount: number) {
    if (
      id &&
      Number.isInteger(amount) &&
      active &&
      amount >= minimum(active.type) &&
      amount <= 100
    ) {
      const next = editEffects(stack, { op: 'changeEffect', id, amount })
      preview(tab, { fxDraft: { layerId: l.id, stack: next } })
    } else cancel()
  }
  function cancel() {
    preview(tab, { fxDraft: undefined })
  }
  function finish() {
    const next = useWorkspace.getState().tabs.find((v) => v.session === tab.session)?.fxDraft
    const e = next?.layerId === l.id && next.stack.find((v) => v.id === id)
    if (!e) return
    cancel()
    run({ op: 'changeEffect', id: e.id, amount: e.amount })
  }
  return (
    <div className="effects-box">
      <div className="fx-bar">
        <select
          disabled={!editable || stack.length >= 32}
          value=""
          aria-label={t.addEffect}
          onChange={(e) => {
            const type = effectTypes.find((v) => v === e.target.value)
            if (type) {
              run({ op: 'addEffect', type })
              set('')
            }
          }}
        >
          <option disabled value="">
            {t.addEffect}…
          </option>
          {effectTypes.map((k) => (
            <option value={k} key={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <button
          title={t.bypassEffects}
          aria-label={t.bypassEffects}
          aria-pressed={!!tab.bypassEffects}
          onClick={() => preview(tab, { bypassEffects: !tab.bypassEffects })}
        >
          {tab.bypassEffects ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {stack.map((e, i) => {
        const eye = e.enabled ? 'disableEffect' : 'enableEffect'
        const actions = [
          ['fxUp', ArrowUp, () => run({ op: 'reorderEffect', id: e.id, index: i - 1 }), i === 0],
          [
            'fxDown',
            ArrowDown,
            () => run({ op: 'reorderEffect', id: e.id, index: i + 1 }),
            i === stack.length - 1,
          ],
          ['resetEffect', RotateCcw, () => run({ op: 'resetEffect', id: e.id }), false],
          [
            'duplicateEffect',
            Copy,
            () => run({ op: 'duplicateEffect', id: e.id }),
            stack.length === 32,
          ],
          ['removeEffect', Trash2, () => run({ op: 'removeEffect', id: e.id }), false],
        ] as const
        const expanded = context === e.id
        return (
          <div
            key={e.id}
            className={'fx-item' + (id === e.id ? ' active' : '')}
            onContextMenu={(ev) => {
              ev.preventDefault()
              set(e.id)
              more(expanded ? '' : e.id)
            }}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape') more('')
            }}
            onDragOver={(ev) => ev.preventDefault()}
            onDrop={(ev) => {
              ev.preventDefault()
              const from = ev.dataTransfer.getData('application/x-bara-effect')
              if (from && from !== e.id && editable && stack.some((x) => x.id === from))
                run({ op: 'reorderEffect', id: from, index: i })
            }}
          >
            <div className="fx-bar">
              <button
                title={t[eye]}
                aria-label={t[eye]}
                disabled={!editable}
                onClick={() => run({ op: eye, id: e.id })}
              >
                {e.enabled ? <Eye /> : <EyeOff />}
              </button>
              <button
                draggable={editable}
                onDragStart={(ev) => {
                  ev.stopPropagation()
                  ev.dataTransfer.setData('application/x-bara-effect', e.id)
                }}
                className="fx-select"
                onClick={() => {
                  set(e.id)
                  more('')
                }}
                aria-pressed={id === e.id}
              >
                <GripVertical />
                {t[e.type]}
              </button>
              <small>{draft[i]?.amount}%</small>
            </div>
            {id === e.id && active && (
              <>
                <div className="fx-bar">
                  <input
                    type="range"
                    disabled={!editable}
                    aria-label={t[e.type] + ' %'}
                    value={active.amount}
                    min={minimum(e.type)}
                    max={100}
                    onChange={(ev) => change(ev.target.valueAsNumber)}
                    onPointerUp={finish}
                    onBlur={finish}
                    onKeyUp={(ev) => {
                      if (ev.key !== 'Escape') finish()
                    }}
                    onPointerCancel={cancel}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Escape') cancel()
                    }}
                  />
                  <input
                    type="number"
                    disabled={!editable}
                    key={e.id + e.revision}
                    aria-label={t[e.type]}
                    defaultValue={active.amount}
                    min={minimum(e.type)}
                    max={100}
                    onChange={(ev) => change(ev.target.valueAsNumber)}
                    onBlur={(ev) => {
                      finish()
                      ev.target.value = String(e.amount)
                    }}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Escape') {
                        cancel()
                        ev.currentTarget.blur()
                      } else if (ev.key === 'Enter') ev.currentTarget.blur()
                    }}
                  />
                </div>
                <div className={expanded ? 'fx-options' : 'fx-bar'}>
                  {expanded && (
                    <>
                      <button onClick={() => more('')}>{t.changeEffect}</button>
                      <button disabled={!editable} onClick={() => run({ op: eye, id: e.id })}>
                        {t[eye]}
                      </button>
                    </>
                  )}
                  {actions.map(([key, Icon, fn, off]) => (
                    <button
                      key={key}
                      title={t[key]}
                      aria-label={t[key]}
                      disabled={!editable || off}
                      onClick={fn}
                    >
                      <Icon />
                      {expanded && t[key]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function LayerInfo({ tab, l }: Props) {
  const t = useText(),
    tree = new LayerTree(tab.doc.layers),
    can = access(tab, tree, l),
    graph = new Dependencies(tree, tab.doc.links)
  const b = layerRegions(tab.doc, l).visual
  const keys: TextKey[] = []
  if (can.move) keys.push('moveLayer')
  if (can.transform) keys.push('freeTransform')
  if (can.effects) keys.push('effects')
  if (can.rasterize) keys.push('rasterize')
  const count = l.resourceId ? graph.dependents('source:' + l.resourceId).length : 0
  return (
    <>
      {l.type === 'group' && (
        <button
          disabled={!can.edit || tab.selected.length !== 1}
          title={t.passLimit}
          onClick={() => attempt(() => togglePass(tab))}
        >
          {t.groupComposition} · {t[l.composition ?? 'isolated']}
        </button>
      )}
      <details>
        <summary>{t.sourceInfo}</summary>
        <div>
          {t.layerId} · {l.id}
        </div>
        <div>
          {t.parentGroup} · {l.parentId ? tree.get(l.parentId).name : '—'}
        </div>
        <div>
          {t.label} · {t[l.label]}
        </div>
        <div>
          {t.visualBounds} · {Math.ceil(b.width)} × {Math.ceil(b.height)} px
        </div>
        {l.resourceId && (
          <div>
            RGBA/8 · {t.references} × {count} ·{' '}
            {(resources.sizeOf(l.resourceId) / 1048576).toFixed(2)} MiB
          </div>
        )}
        <div>
          {t.dependencies} · {graph.dependencies(l.id).length} · {t.schemaInfo} v{l.schemaVersion}
        </div>
        <div>
          {t.capability} · {keys.map((k) => t[k]).join(', ') || '—'}
        </div>
      </details>
    </>
  )
}
export function LayerDiagnostics({ tab }: { tab: Tab }) {
  const t = useText(),
    tree = new LayerTree(tab.doc.layers),
    graph = new Dependencies(tree, tab.doc.links),
    fx = tree.layers.flatMap((l) => l.effects ?? [])
  const metrics = useSyncExternalStore(diagnostics.subscribe, () => diagnostics.get(tab.session))
  const sources = [...imageIds(tab.doc)]
  const chains = new Chains(tree),
    groups = tab.doc.links ?? [],
    items = [...chains.byBase.values()],
    clips = items.flat()
  const [forced, force] = useState(blendStats.forced)
  const native = nativeCount(),
    active = tree.get(tab.doc.activeLayerId),
    attemptsBlend = blendStats.hits + blendStats.misses
  const attempts = clipStats.hits + clipStats.misses
  const rows = [
    [t.linkMembers, groups.reduce((n, g) => n + g.ids.length, 0)],
    [
      t.linkCount,
      [
        groups.length,
        Math.max(0, ...groups.map((g) => g.ids.length)),
        groups.filter((g) => !g.enabled || tab.independent?.includes(g.id)).length,
      ].join(' / '),
    ],
    [t.clipLayers, clips.length],
    [t.clipCount, items.length + ' / ' + Math.max(0, ...items.map((list) => list.length))],
    [
      t.clipGroups,
      tree.layers.filter((l) => l.type === 'group' && (l.clip || chains.byBase.has(l.id))).length,
    ],
    [
      t.clipCheck,
      tree.layers.filter((l) => l.clip && !tree.byId.has(l.clip.base)).length +
        ' / ' +
        graph.cycles(),
    ],
    [
      t.clipCache,
      clipStats.count +
        ' / ' +
        (clipStats.bytes / 1048576).toFixed(1) +
        ' MiB / ' +
        (attempts ? ((100 * clipStats.hits) / attempts).toFixed(1) + '%' : '—'),
    ],
    [t.clipTiming, clipStats.lastMs.toFixed(1) + ' / ' + clipStats.alphaMs.toFixed(1) + ' ms'],
    [t.blendCount, [modes.length, native, modes.length, 0].join(' / ')],
    [t.blendPath, operation(active) ? 'Canvas 2D' : 'CPU'],
    [
      t.blendActive,
      [
        tree.layers.filter((l) => l.blending?.enabled).length,
        tree.layers.filter((l) => l.blending && !l.blending.rgb.every(Boolean)).length,
      ].join(' / '),
    ],
    [
      t.blendTime,
      [blendStats.lastMs, blendStats.rangeMs, blendStats.previewMs]
        .map((n) => n.toFixed(2))
        .join(' / '),
    ],
    [
      t.blendCache,
      (attemptsBlend ? ((blendStats.hits / attemptsBlend) * 100).toFixed(1) + '%' : '—') +
        ' / ' +
        (blendStats.bytes / 1048576).toFixed(2),
    ],
    [
      t.blendCheck,
      [
        tree.layers.filter((l) => l.blending && !blendingSchema.safeParse(l.blending).success)
          .length,
        tree.layers.filter((l) => !modes.includes(l.blendMode)).length,
      ].join(' / '),
    ],
    [t.linkTiming, linkStats.lastMs.toFixed(2) + ' ms'],
    [t.docIdentifier, tab.doc.id],
    [t.docRevision, tab.doc.revision],
    [t.raster, tree.layers.filter((l) => !!l.resourceId).length],
    [t.visible, tree.layers.filter((l) => tree.visible(l)).length],
    [t.hiddenLayer, tree.layers.filter((l) => !tree.visible(l)).length],
    [t.locked, tree.layers.filter((l) => !tree.allowed(l)).length],
    [t.missingSources, sources.filter((id) => !resources.has(id)).length],
    [
      t.compMissing,
      tab.doc.comps?.reduce(
        (n, c) =>
          n +
          Object.keys(c.states).filter((id) => tree.byId.get(id)?.type !== c.states[id]?.type)
            .length,
        0,
      ) ?? 0,
    ],
    [t.thumbBytes, (cache.stats(tab.session).thumbBytes / 1048576).toFixed(2) + ' MiB'],
    [t.renderLast, metrics ? metrics.ms.toFixed(2) + ' ms' : '—'],
    [t.layers, tree.layers.length],
    [t.groups, tree.layers.filter((l) => l.type === 'group').length],
    [t.depthMax, Math.max(...tree.layers.map((l) => tree.ancestors(l).length))],
    [t.layerComps, tab.doc.comps?.length ?? 0],
    [t.fxCount, fx.filter((e) => e.enabled).length + ' / ' + fx.filter((e) => !e.enabled).length],
    [
      t.sharedSources,
      [...imageIds(tab.doc)].filter((id) => graph.dependents('source:' + id).length > 1).length,
    ],
    [
      t.layerResource,
      (sources.reduce((n, id) => n + resources.sizeOf(id), 0) / 1048576).toFixed(2) + ' MiB',
    ],
    [t.fxCache, (effectStats.bytes / 1048576).toFixed(2) + ' MiB · ' + effectStats.hits],
    [t.fxMemory, (effectStats.peak / 1048576).toFixed(2) + ' MiB'],
    [t.fxBudget, effectStats.lastMs.toFixed(2) + ' ms'],
    [t.dependencies, tree.layers.reduce((n, l) => n + graph.dependencies(l.id).length, 0)],
  ]
  return (
    <div className="selected-props">
      <label>
        <input
          type="checkbox"
          checked={forced}
          onChange={(e) => {
            blendStats.forced = e.target.checked
            force(e.target.checked)
            releaseBlends()
            cache.clear()
          }}
        />
        {t.forceSoftware}
      </label>
      {rows.map(([k, v]) => (
        <div key={k}>
          {k} · {v}
        </div>
      ))}
    </div>
  )
}

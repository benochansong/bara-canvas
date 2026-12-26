import { openLut } from '../../../services/luts'
import { openGrade } from '../../../services/grading'
import { openGradient, definition } from '../../../services/gradients'
import { FilterRows } from '../../filters/Layers'
import { SymbolIcon } from '../../adjust/chooser'
import { showPanel } from '../../layout/store'
import { VectorThumb, vectorDrop } from '../../vector/Thumb'
import { leave, vectorTarget, useVector } from '../../../services/vectorEditor'
import { filtering as filterBrush } from '../../../engines/local/model'
import { useFilter } from '../../../stores/local'
import { useClone } from '../../../stores/clone'
import { openLibrary } from '../../../stores/library'
import { useDrawing } from '../../../stores/drawing'
import { target as paintTarget, onMask } from '../../../services/brush'
import { useBrush } from '../../../stores/brush'
import { dragging } from '../../masks/Transfer'
import { MaskThumb, AddMask } from '../../masks/Panel'
import { run as selectRun } from '../../../services/selection'
import { transparency } from '../../../services/selectedPixels'
import { Badge } from '../smart/Details'
import { filterKey } from '../smart/Editors'
import { StyleList } from '../styles/Editor'
import { BlendSelector } from '../blending/Selector'
import { Chains, clipImpact, baseBelow } from '../../../core/layer/clipping'
import { linkIndex } from '../../../core/layer/links'
import { toggleIndependent, clip } from '../../../services/relationships'
import { notice } from '../../../services/lifecycle'
import { attempt } from './Effects'
import { Link2, Unlink2, CornerDownRight } from 'lucide-react'
import { Fragment } from 'react'
import { Scaling, Sparkles } from 'lucide-react'
import { Effects, Fill } from './Effects'
import { Isolation } from './Advanced'
import { isolated } from '../../../stores/workspace'
import { access } from '../../../services/advanced'
import { createPortal } from 'react-dom'
import { useMemo, useState, useRef, useEffect, useLayoutEffect, type DragEvent } from 'react'
import {
  ChevronRight,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Move,
  Paintbrush,
  Grid2x2,
  Plus,
  FolderPlus,
  Folder,
  Trash2,
  PenLine,
  Ellipsis,
  X,
  Layers,
} from 'lucide-react'
import type { RasterDocument } from '../../../core/document/model'
import { LayerTree, rangeSelection } from '../../../core/layer/tree'
import { plan, type Destination } from '../../../core/layer/operations'
import { labels, locks, type Layer, type Lock as LockKey } from '../../../core/layer/model'
import { modes } from '../../../core/layer/blend'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import { useText, type TextKey } from '../../../i18n'
import type { MenuItem } from '../../menus/MenuBar'
import { Canvas } from '../../viewport/Canvas'
import { perform } from './actions'

const icons = {
  transformLock: Scaling,
  effectLock: Sparkles,
  locked: Lock,
  positionLock: Move,
  pixelLock: Paintbrush,
  alphaLock: Grid2x2,
}
export function Controls({ tab, targets, props }: { tab: Tab; targets: Layer[]; props?: boolean }) {
  const tree = new LayerTree(tab.doc.layers)
  const t = useText(),
    first = targets[0],
    disabled = !first || targets.some((l) => !access(tab, tree, l).opacity)
  const mixed = targets.some((l) => l.opacity !== first?.opacity)
  const blend = targets.some((l) => l.blendMode !== first?.blendMode)
    ? ''
    : (first?.blendMode ?? 'normal')
  const opacity = tab.previewOpacity ?? first?.opacity ?? 1
  const preview = (previewOpacity?: number) =>
    useWorkspace.getState().patch(tab.session, (t) => ({ ...t, previewOpacity }))
  function finish() {
    const value = useWorkspace
      .getState()
      .tabs.find((t) => t.session === tab.session)?.previewOpacity
    if (value === undefined) return
    preview()
    perform({ kind: 'attributes', values: { opacity: value } })
  }
  const changeLock = (key: LockKey) =>
    perform({ kind: 'lock', key, value: !targets.every((l) => l[key]) })
  return (
    <>
      <div className="layer-mode">
        <BlendSelector
          key={tab.session}
          tab={tab}
          mode={blend}
          disabled={disabled || targets.some((l) => l.composition === 'passThrough')}
          targets={targets.map((l) => l.id)}
        />
        {t.opacity}
        <input
          aria-label={t.opacity}
          disabled={disabled}
          type="number"
          min={0}
          max={100}
          placeholder="—"
          title={mixed ? t.mixed : t.opacity}
          key={tab.selected.join() + first?.opacity + mixed}
          defaultValue={mixed ? '' : Math.round(opacity * 100)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              preview()
              e.currentTarget.value = mixed ? '' : String(Math.round((first?.opacity ?? 1) * 100))
              e.currentTarget.blur()
            } else if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onChange={(e) => {
            const n = e.target.valueAsNumber
            preview(Number.isFinite(n) ? Math.min(100, Math.max(0, n)) / 100 : undefined)
          }}
          onBlur={(e) => {
            finish()
            e.target.value = mixed ? '' : String(Math.round(opacity * 100))
          }}
        />
        %
      </div>
      <Fill tab={tab} targets={targets} disabled={disabled} />
      <div className={props ? 'props-lock' : 'lock-strip'}>
        {locks.map((key) => {
          const Icon = icons[key],
            on = !!first && targets.every((l) => l[key]),
            partial = !on && targets.some((l) => l[key])
          return (
            <button
              key={key}
              aria-label={t[key]}
              title={t[key] + (partial ? ' · ' + t.mixed : '')}
              disabled={
                !first ||
                !!tab.pending ||
                targets.some((l) => !tree.allowed(l, key === 'locked' ? 'lock' : 'edit'))
              }
              aria-pressed={partial ? 'mixed' : on}
              onClick={() => changeLock(key)}
            >
              <Icon />
            </button>
          )
        })}
        <input
          type="range"
          aria-label={t.opacity + ' %'}
          disabled={disabled}
          min={0}
          max={100}
          value={Math.round(opacity * 100)}
          onChange={(e) => preview(e.target.valueAsNumber / 100)}
          onPointerUp={finish}
          onBlur={finish}
          onPointerCancel={() => preview()}
          onKeyUp={(e) => {
            if (e.key !== 'Escape') finish()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') preview()
          }}
        />
      </div>
    </>
  )
}
const colors = {
  none: 'transparent',
  red: '#eb6262',
  orange: '#eb934a',
  yellow: '#f4cd5d',
  green: '#43c395',
  blue: '#5b9df6',
  violet: '#b385ff',
  gray: '#929bab',
}
const sizes = { small: 34, medium: 44, large: 62 }
type Popup = { x: number; y: number }
type Drop = {
  id: string
  where: Destination
  valid: boolean
  hint?: TextKey
  copy?: boolean
  solo?: boolean
  attach?: boolean
  detach?: boolean
  base?: string
}
interface Props {
  tab: Tab
  menu: MenuItem[]
  screen: RasterDocument
}
type ListMemory = {
  query: string
  filter: string
  collapsed: string[]
  size: keyof typeof sizes
  offset: number
}
const memory = new Map<string, ListMemory>()
useWorkspace.subscribe(({ tabs }, old) => {
  if (tabs.length < old.tabs.length)
    for (const key of memory.keys()) if (!tabs.some((t) => t.session === key)) memory.delete(key)
})
export function LayerList({ tab, menu, screen }: Props) {
  useFilter((s) => s.profiles[s.last].output)
  const painting = useWorkspace(
    (s) =>
      filterBrush(s.tool) ||
      s.tool === 'brush' ||
      s.tool === 'stamp' ||
      s.tool === 'healing' ||
      s.tool === 'spotHealing',
  )
  useDrawing()
  useBrush((s) => s.mask)
  useClone((s) => s.transfer)
  const vector = useVector((s) => vectorTarget(tab, s))
  const paintingMask = onMask(tab)
  const t = useText(),
    { doc, selected } = tab,
    tree = useMemo(() => new LayerTree(doc.layers), [doc.layers])
  const state = useWorkspace.getState()
  const links = linkIndex(doc.links),
    chains = new Chains(tree)
  const highlighted = new Set(selected.map((id) => links.get(id)))
  const [related, light] = useState('')
  const copy = useRef(false)
  const [edge, hover] = useState('')
  const last = memory.get(tab.session)
  const [query, search] = useState(last?.query ?? ''),
    [filter, setFilter] = useState(last?.filter ?? '')
  const [collapsed, fold] = useState<string[]>(last?.collapsed ?? [])
  const [popup, show] = useState<Popup>()
  const [drop, mark] = useState<Drop>()
  const [size, resize] = useState<keyof typeof sizes>(last?.size ?? 'medium')
  const [offset, scroll] = useState(last?.offset ?? 0)
  const list = useRef<HTMLDivElement>(null),
    context = useRef<HTMLDivElement>(null)
  const anchor = useRef(doc.activeLayerId),
    drag = useRef<string[]>([])
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = memory.get(tab.session)?.offset ?? 0
  }, [tab.session])
  useLayoutEffect(() => {
    memory.set(tab.session, { query, filter, collapsed, size, offset })
  }, [query, filter, collapsed, size, offset, tab.session])
  const filtering = !!(query || filter)
  const rows = useMemo(() => {
    function matches(l: Layer) {
      const attrs = [
        l.type,
        tree.visible(l) ? 'visible' : 'hiddenLayer',
        locks.some((k) => l[k]) ? 'locked' : 'unlocked',
        l.label,
        l.blendMode,
      ]
      return (
        (!filter || attrs.includes(filter as (typeof attrs)[number])) &&
        l.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())
      )
    }
    const shown = new Set<Layer>()
    for (const l of doc.layers) {
      const path = tree.ancestors(l)
      if (filtering) {
        if (matches(l)) {
          shown.add(l)
          path.forEach((p) => shown.add(p))
        }
      } else if (!path.some((p) => collapsed.includes(p.id))) shown.add(l)
    }
    return doc.layers.filter((l) => shown.has(l)).reverse()
  }, [tree, doc.layers, filter, query, filtering, collapsed])
  const [expanded, expand] = useState(''),
    [sub, enter] = useState<MenuItem['section']>()
  const extra = 152,
    fxIndex = rows.findIndex(
      (l) =>
        l.id === expanded &&
        (!!l.effects?.length ||
          !!l.style?.effects.length ||
          !!l.smart?.filters.length ||
          !!l.filterStack) &&
        selected.length === 1 &&
        selected[0] === l.id,
    )
  const height = sizes[size]
  const top = (i: number) => i * height + (fxIndex >= 0 && i > fxIndex ? extra : 0)
  const only = isolated(tree, tab)
  const [viewHeight, measure] = useState(300)
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) => measure(entries[0]!.contentRect.height))
    observer.observe(list.current!)
    return () => observer.disconnect()
  }, [])
  const capacity = Math.max(12, Math.ceil(viewHeight / height) + 6)
  const start = Math.max(
    0,
    Math.min(
      rows.length - capacity,
      Math.floor(
        (offset -
          (fxIndex >= 0 ? Math.min(extra, Math.max(0, offset - top(fxIndex + 1) + extra)) : 0)) /
          height,
      ) - 3,
    ),
  )
  const subset = rows.slice(start, start + capacity)
  const activeId = doc.activeLayerId
  const priorActive = useRef(activeId)
  useEffect(() => {
    if (priorActive.current === activeId) return
    priorActive.current = activeId
    const l = tree.get(activeId)
    if (!rows.includes(l) && !filtering)
      fold((ids) => ids.filter((id) => !tree.ancestors(l).some((a) => a.id === id)))
  }, [activeId, filtering, rows, tree])
  const index = rows.findIndex((l) => l.id === activeId)
  useLayoutEffect(() => {
    const node = list.current
    if (!node || index < 0 || filtering) return
    const y = index * height + (fxIndex >= 0 && index > fxIndex ? extra : 0)
    if (y < node.scrollTop) node.scrollTop = y
    else if (y + height > node.scrollTop + node.clientHeight)
      node.scrollTop = y + height - node.clientHeight
  }, [activeId, height, index, filtering, fxIndex])
  useEffect(() => {
    function close(e: PointerEvent) {
      if (!context.current?.contains(e.target as Node)) show(undefined)
    }
    function cancel(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        show(undefined)
        drag.current = []
        mark(undefined)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', cancel)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', cancel)
    }
  }, [])
  function over(e: DragEvent<HTMLDivElement>, l: Layer) {
    if (filtering || !drag.current.length) return
    e.preventDefault()
    const node = list.current!,
      box = node.getBoundingClientRect()
    if (e.clientY < box.top + 22) node.scrollTop -= height
    if (e.clientY > box.bottom - 22) node.scrollTop += height
    const y = (e.clientY - e.currentTarget.getBoundingClientRect().top) / height
    const where =
      l.type === 'group' && y > 0.25 && y < 0.75 ? 'inside' : y < 0.5 ? 'above' : 'below'
    const flags = {
      copy: copy.current || e.altKey,
      solo: e.shiftKey,
      detach: e.shiftKey,
      attach: !e.shiftKey && (e.ctrlKey || e.metaKey),
    }
    let base: string | undefined
    let valid = true,
      hint: TextKey | undefined
    try {
      const result = plan(
        doc,
        selected,
        { kind: 'drop', target: l.id, where, ...flags },
        drag.current,
        true,
      )
      const moved = result?.after.layers.find((n) =>
        flags.copy ? result.after.selected.includes(n.id) : drag.current.includes(n.id),
      )
      base = moved?.clip?.base
      if (result && doc.layers.some((v) => v.clip)) {
        const impact = clipImpact(doc.layers, result.after.layers)
        hint = impact.released
          ? 'clipBreak'
          : impact.changed
            ? 'clipSwitch'
            : drag.current.some((id) => chains.byBase.has(id))
              ? 'clipMove'
              : 'clipKeep'
      }
    } catch {
      valid = false
    }
    if (base && !tree.get(drag.current[0]!).clip) hint = 'cxAttach'
    if (flags.copy) hint = 'cxCopy'
    e.dataTransfer.dropEffect = valid ? (flags.copy ? 'copy' : 'move') : 'none'
    mark({ id: l.id, where, valid, base, ...flags, hint: valid ? hint : 'clipInvalid' })
  }
  function select(id: string, add = false, range = false) {
    const ids = rangeSelection(
      selected,
      rows.map((l) => l.id),
      anchor.current,
      id,
      add,
      range,
    )
    if (!range) anchor.current = id
    state.selectLayers(ids, id)
  }
  const action = (key: TextKey) => menu.find((m) => m.key === key)
  const tools = [
    ['newLayer', Plus],
    ['newGroup', FolderPlus],
    ['groupLayers', Layers],
    [
      selected.some((id) => links.has(id)) && action('linkLayers')?.disabled
        ? 'unlinkLayers'
        : 'linkLayers',
      selected.some((id) => links.has(id)) && action('linkLayers')?.disabled ? Unlink2 : Link2,
    ],
    ['duplicateLayer', Copy],
    ['deleteLayer', Trash2],
  ] as const
  return (
    <>
      <div className="layer-find">
        <input
          type="search"
          aria-label={t.layerSearch}
          placeholder={t.layerSearch}
          value={query}
          onChange={(e) => {
            search(e.target.value)
            if (list.current) list.current.scrollTop = 0
          }}
        />
        <select aria-label={t.filter} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">{t.filter}</option>
          {(
            [
              'image',
              'raster',
              'group',
              'background',
              'visible',
              'hiddenLayer',
              'locked',
              'unlocked',
              ...labels,
              ...modes,
            ] as const
          ).map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        {filtering && (
          <button
            title={t.resetSearch}
            aria-label={t.resetSearch}
            onClick={() => {
              search('')
              setFilter('')
            }}
          >
            <X />
          </button>
        )}
        <button
          aria-label={t.layerMenu}
          title={t.layerMenu}
          onClick={(e) => (enter(undefined), show({ x: e.clientX, y: e.clientY }))}
        >
          <Ellipsis />
        </button>
      </div>
      {drop?.hint && <div className="clip-hint">{t[drop.hint]}</div>}
      <Isolation tab={tab} panel />
      <Controls tab={tab} targets={tree.roots(selected)} />
      {filtering && <small className="filter-note">{t.filteredMove}</small>}
      {tab.solo && (
        <button className="solo" onClick={() => action('endSolo')?.run?.()}>
          {t.endSolo}
        </button>
      )}
      <div className="layer-list" ref={list} onScroll={(e) => scroll(e.currentTarget.scrollTop)}>
        <div style={{ height: top(start) }} />
        {subset.map((l) => {
          const id = l.id,
            group = l.type === 'group',
            hidden = collapsed.includes(id)
          const Arrow = hidden ? ChevronRight : ChevronDown,
            Icon = l.locked ? Lock : Unlock
          const depth = tree.ancestors(l).length
          const linked = links.get(id),
            paused = linked && (!linked.enabled || tab.independent?.includes(linked.id))
          const border = baseBelow(tree, l)
          const canClip = border && border.type !== 'adjustment' && tree.allowed(l) && !tab.pending
          const relation = l.clip ? tree.get(l.clip.base) : undefined,
            chain = chains.byBase.get(id)
          const visible = tab.solo ? screen.layers.find((n) => n.id === id)!.visible : l.visible
          const expandedHere = fxIndex >= 0 && id === expanded
          return (
            <Fragment key={id}>
              <div
                data-linked={
                  linked && highlighted.has(linked) && !selected.includes(id)
                    ? 'related'
                    : undefined
                }
                data-stack-active={
                  (related && (id === related || relation?.id === related)) ||
                  drop?.base === id ||
                  undefined
                }
                onMouseEnter={() => light(relation?.id ?? (chain ? id : ''))}
                data-clip={relation ? 'member' : chain ? 'base' : undefined}
                data-only={only ? (only.set.has(id) ? 'inside' : 'outside') : undefined}
                data-id={id}
                style={{
                  height,
                  borderLeftColor: colors[l.label],
                  paddingLeft: 4 + Math.min(depth, 5) * 7 + (relation ? 8 : 0),
                }}
                className={
                  'layer ' +
                  (selected.includes(id) ? 'chosen ' : '') +
                  (activeId === id ? 'focused ' : '') +
                  (drop?.id === id ? (drop.valid ? drop.where : 'invalid') : '')
                }
                onMouseMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  const next = e.altKey && e.clientY >= r.bottom - 8 ? id : ''
                  if (next !== edge) hover(next)
                }}
                onMouseLeave={() => {
                  hover('')
                  light('')
                }}
                onClickCapture={(e) => {
                  if (!e.altKey || e.clientY < e.currentTarget.getBoundingClientRect().bottom - 8)
                    return
                  e.stopPropagation()
                  e.preventDefault()
                  hover('')
                  if (!canClip) {
                    notice(t.badClip)
                    return
                  }
                  if (l.clip && chains.chain(l).at(-1) !== l && !window.confirm(t.clipShift)) return
                  attempt(() => clip(tab, l.clip ? 'releaseClip' : 'createClip', [id]))
                }}
                draggable={!filtering}
                onDragStart={(e) => {
                  if (!selected.includes(id)) select(id)
                  drag.current = selected.includes(id) ? selected : [id]
                  copy.current = e.altKey
                  e.dataTransfer.effectAllowed = 'copyMove'
                  e.dataTransfer.setData('application/x-bara-layer', id)
                }}
                onDragOver={(e) => {
                  if (!vectorDrop(e, l) && !dragging(e, id)) over(e, l)
                }}
                onDragEnd={() => {
                  mark(undefined)
                  drag.current = []
                }}
                onDrop={(e) => {
                  if (vectorDrop(e, l, true) || dragging(e, id, true)) return
                  e.preventDefault()
                  if (drop?.valid && drop.id === id && drag.current.length && !filtering) {
                    perform(
                      {
                        kind: 'drop',
                        target: id,
                        where: drop.where,
                        copy: drop.copy,
                        solo: drop.solo,
                        attach: drop.attach,
                        detach: drop.detach,
                      },
                      drag.current,
                    )
                    if (drop.hint === 'clipBreak' || drop.hint === 'clipSwitch')
                      notice(t[drop.hint])
                    if (drop.where === 'inside') fold(collapsed.filter((n) => n !== id))
                  }
                  mark(undefined)
                  drag.current = []
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  if (!selected.includes(id)) select(id)
                  enter(undefined)
                  show({ x: e.clientX, y: e.clientY })
                }}
              >
                <button
                  aria-label={visible ? t.hide : t.show}
                  title={(visible ? t.hide : t.show) + ' · Alt ' + t.solo}
                  onClick={(e) => {
                    if (e.altKey || tab.solo)
                      state.patch(tab.session, (s) => ({
                        ...s,
                        solo: e.altKey && s.solo !== id ? id : undefined,
                      }))
                    else
                      perform(
                        { kind: 'attributes', values: { visible: !l.visible } },
                        selected.includes(id) ? selected : [id],
                      )
                  }}
                >
                  {visible ? <Eye /> : <EyeOff />}
                </button>
                {edge === id && (
                  <span className="clip-line">
                    {canClip ? (l.clip ? t.releaseClip : t.createClip) : t.badClip}
                  </span>
                )}
                {relation && (
                  <button
                    className="clip-mark"
                    aria-label={t.selectBase}
                    title={t.clipBase + ' · ' + relation.name}
                    onClick={() => select(relation.id)}
                  >
                    <CornerDownRight />
                  </button>
                )}
                {group && (
                  <button
                    aria-label={l.name}
                    aria-expanded={!hidden}
                    onClick={() =>
                      fold(hidden ? collapsed.filter((x) => x !== id) : [...collapsed, id])
                    }
                  >
                    <Arrow />
                  </button>
                )}
                <button
                  className={'select-layer' + (tab.keyObject === id ? ' is-key' : '')}
                  title={[...tree.ancestors(l).reverse(), l].map((n) => n.name).join(' / ')}
                  aria-pressed={selected.includes(id)}
                  onClick={(e) => {
                    if (
                      l.type === 'adjustment' &&
                      (e.target as HTMLElement).closest('.thumbnail')
                    ) {
                      leave()
                      paintTarget(tab, false)
                      select(id, false, false)
                      if (l.adjustment.kind !== 'grade' && l.adjustment.kind !== 'lut')
                        showPanel('properties')
                      return
                    }
                    if ((e.ctrlKey || e.metaKey) && (e.target as HTMLElement).closest('.thumbnail'))
                      selectRun(() => transparency(tab, id, e.shiftKey))
                    else {
                      if (vector) leave()
                      if (painting || paintingMask) paintTarget(tab, false)
                      select(id, e.ctrlKey || e.metaKey, e.shiftKey)
                    }
                  }}
                  onDoubleClick={(e) =>
                    l.type === 'adjustment' && l.adjustment.kind === 'grade'
                      ? openGrade(l.id)
                      : l.type === 'adjustment' && l.adjustment.kind === 'lut'
                        ? openLut(l.id)
                        : definition(l) && (e.target as HTMLElement).closest('.thumbnail')
                          ? openGradient(l.id)
                          : l.type === 'adjustment' &&
                              (e.target as HTMLElement).closest('.thumbnail')
                            ? showPanel('properties')
                            : action(
                                (e.target as HTMLElement).closest('.layer-title')
                                  ? 'rename'
                                  : l.smart && (e.target as HTMLElement).closest('.thumbnail')
                                    ? 'smartEdit'
                                    : 'layerStyle',
                              )?.run?.()
                  }
                >
                  {group && <Folder />}
                  {chain && (
                    <b className="clip-base" title={t.clipBase + ' · ' + chain.length}>
                      {chain.length}
                    </b>
                  )}
                  <span
                    className={
                      (painting || l.pasteMask || l.vectorMask) &&
                      !vector &&
                      !paintingMask &&
                      id === tab.doc.activeLayerId
                        ? 'thumbnail br-target'
                        : 'thumbnail'
                    }
                    style={{ height: height - 12, width: height - 5 }}
                  >
                    {l.smart && <Badge a={l.smart.asset} />}
                    {l.type === 'adjustment' ? (
                      <SymbolIcon kind={l.adjustment.kind} />
                    ) : (
                      <Canvas
                        session={tab.session}
                        doc={screen}
                        layer={screen.layers.find((n) => n.id === id)!}
                      />
                    )}
                  </span>
                  {l.pasteMask && <MaskThumb tab={tab} l={l} />}
                  {l.vectorMask && <VectorThumb tab={tab} l={l} />}
                  <span className="layer-title">{l.name}</span>
                </button>
                {(!!l.effects?.length ||
                  !!l.style?.effects.length ||
                  !!l.smart?.filters.length ||
                  !!l.filterStack) && (
                  <button
                    className="fx-badge"
                    title={
                      l.filterStack
                        ? t.sfStack
                        : l.style
                          ? t.layerStyle
                          : t.effects +
                            ' · ' +
                            l.effects?.filter((e) => e.enabled).length +
                            '/' +
                            l.effects?.length
                    }
                    aria-label={l.filterStack ? t.sfStack : t.effects}
                    aria-expanded={expandedHere}
                    onClick={() => {
                      select(id)
                      expand(expandedHere ? '' : id)
                    }}
                  >
                    ƒx
                  </button>
                )}
                {linked && (
                  <button
                    className="link-mark"
                    title={
                      linked.name +
                      ' · ' +
                      linked.ids.length +
                      ' · ' +
                      (paused ? t.resumeLink : t.independent)
                    }
                    disabled={!linked.enabled || !!tab.pending}
                    aria-label={linked.name + ' · ' + linked.ids.length}
                    aria-pressed={!paused}
                    onClick={() => toggleIndependent(tab, linked.id)}
                  >
                    {paused ? <Unlink2 /> : <Link2 />}
                  </button>
                )}
                {activeId === id && (
                  <button
                    aria-label={t.rename}
                    title={t.rename}
                    onClick={() => {
                      select(id)
                      action('rename')?.run?.()
                    }}
                  >
                    <PenLine />
                  </button>
                )}
                <button
                  className={locks.some((k) => l[k]) ? 'has-lock' : 'row-lock'}
                  aria-label={l.locked ? t.unlockLayer : t.locked}
                  title={
                    locks
                      .filter((k) => l[k])
                      .map((k) => t[k])
                      .join(', ') || t.locked
                  }
                  onClick={() => perform({ kind: 'lock', key: 'locked', value: !l.locked }, [id])}
                >
                  <Icon />
                </button>
              </div>
              {expandedHere && (
                <div style={{ height: extra }} className="fx-drawer">
                  {l.filterStack && <FilterRows tab={tab} l={l} />}
                  {!!l.smart?.filters.length && (
                    <div className="so-filters">
                      {t.smartFilters}
                      {l.smart.filters.map((f) => (
                        <button
                          key={f.id}
                          onDoubleClick={() => action('smartFilters')?.run?.(f.id)}
                        >
                          {f.enabled ? '●' : '○'} {t[filterKey(f.type)]}
                        </button>
                      ))}
                    </div>
                  )}
                  {l.style && (
                    <StyleList tab={tab} l={l} edit={(id) => action('layerStyle')?.run?.(id)} />
                  )}
                  {!!l.effects?.length && <Effects tab={tab} l={l} />}
                </div>
              )}
            </Fragment>
          )
        })}
        <div style={{ height: top(rows.length) - top(start + subset.length) }} />
      </div>
      <div className="layer-tools">
        <span>
          {selected.length} / {doc.layers.length}
        </span>
        <button
          className="style-launch"
          aria-label={t.layerStyle}
          title={t.layerStyle}
          disabled={action('layerStyle')?.disabled}
          onClick={() => action('layerStyle')?.run?.()}
        >
          ƒx
        </button>
        <AddMask tab={tab} />
        {tools.map(([key, Icon]) => (
          <button
            key={key}
            title={t[key]}
            aria-label={t[key]}
            disabled={action(key)?.disabled}
            onClick={() => action(key)?.run?.()}
          >
            <Icon />
          </button>
        ))}
      </div>
      {popup &&
        createPortal(
          <div
            className="dropdown layer-popup"
            ref={context}
            style={{
              left: Math.min(innerWidth - 275, popup.x),
              top: Math.max(8, Math.min(innerHeight - 558, popup.y)),
            }}
          >
            <label>
              {t.thumbSize}
              <select value={size} onChange={(e) => resize(e.target.value as keyof typeof sizes)}>
                {(['small', 'medium', 'large'] as const).map((k) => (
                  <option value={k} key={k}>
                    {t[k]}
                  </option>
                ))}
              </select>
            </label>
            {!sub && (
              <button
                onClick={() => {
                  show(undefined)
                  openLibrary('layer')
                }}
              >
                {t.libDefine}
              </button>
            )}
            {sub && <button onClick={() => enter(undefined)}>‹ {t[sub]}</button>}
            {menu
              .flatMap((m, i, all): MenuItem[] => {
                if (sub) return m.section === sub ? [m] : []
                const section = m.section
                if (!section) return [m]
                return i === all.findIndex((v) => v.section === section)
                  ? [{ key: section, title: t[section] + '  ›', run: () => enter(section) }]
                  : []
              })
              .map((m) => (
                <button
                  key={m.key}
                  disabled={m.disabled}
                  title={m.hint && t[m.hint]}
                  className={m.divider ? 'divider' : ''}
                  onClick={() => {
                    if (!menu.some((v) => v.section === m.key)) show(undefined)
                    m.run?.()
                  }}
                >
                  {m.title ?? t[m.key]}
                  <small>{m.shortcut}</small>
                </button>
              ))}
          </div>,
          document.body,
        )}
    </>
  )
}

import { displayDoc } from '../../stores/workspace'
import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { screenPoint, screenToDocument } from '../../engines/render/coordinates'
import {
  angle,
  handles,
  pt,
  reference,
  sub,
  length,
  type Quad,
} from '../../engines/transform/matrix'
import { hits, targets } from '../../engines/transform/selection'
import {
  move,
  workspace,
  useMove,
  start,
  apply,
  cancel,
  safe,
  resetSession,
} from '../../engines/transform/session'
import { pointer, selectedShape } from '../../engines/transform/pointer'
import { moveMenus } from './Transform'
import type { MenuItem } from '../menus/MenuBar'
import { LayerTree } from '../../core/layer/tree'

export function MoveOverlay({ tab, menu }: { tab: Tab; menu: MenuItem[] }) {
  const t = useText(),
    { settings, active: s, guides, problem, readout } = useMove()
  const selected = selectedShape(tab)
  function problemText() {
    if (!problem) return readout
    if (problem === 'lockedTransform') {
      const { tree, leaves } = targets(tab)
      const locked = leaves
        .flatMap((l) => [l, ...tree.ancestors(l)])
        .find((l) => l.locked || l.positionLock || l.transformLock)
      if (locked)
        return (
          locked.name +
          ' · ' +
          t[locked.locked ? 'locked' : locked.positionLock ? 'positionLock' : 'transformLock']
        )
    }
    return t[problem]
  }
  const area = workspace().area
  const point = (p: { x: number; y: number }) => screenPoint(p, tab.doc, area, tab.view)
  const info = s ?? (settings.controlsBox && selected)
  const [context, set] = useState<{ x: number; y: number; items: MenuItem[] }>()
  useEffect(() => {
    function close() {
      set(undefined)
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape' && context) {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc, true)
    }
  }, [context])
  function show(e: ReactMouseEvent) {
    e.preventDefault()
    const pos = screenToDocument(
      pt(e.clientX, e.clientY),
      e.currentTarget.getBoundingClientRect(),
      tab.doc,
      area,
      tab.view,
    )
    const layers = hits(displayDoc(tab, true).layers, pos, settings.minAlpha),
      tree = new LayerTree(tab.doc.layers)
    const items: MenuItem[] = s
      ? [
          { key: 'transformScale', run: () => start() },
          ...moveMenus(tab).slice(1, -3),
          { key: 'resetTransform', run: resetSession },
          { key: 'applyTransform', run: () => safe(() => apply()) },
          { key: 'cancelTransform', run: cancel },
        ]
      : [
          ...Array.from(new Set(layers.flatMap((l) => [l, ...tree.ancestors(l)]))).map((l) => ({
            key: 'layer' as const,
            title: (l.type === 'group' ? '▸ ' : '') + l.name,
            run: () => workspace().selectLayer(l.id),
          })),
          ...menu.filter((i) => i.key === 'duplicateLayer' || i.key === 'properties'),
          ...moveMenus(tab).filter((i) =>
            ['freeTransform', 'alignLayers', 'movePrefs'].includes(i.key),
          ),
        ]
    set({
      x: Math.max(0, Math.min(innerWidth - 256, e.clientX)),
      y: Math.max(0, Math.min(innerHeight - 420, e.clientY)),
      items,
    })
  }
  const q = info ? (info.quad.map(point) as Quad) : null
  const disabled = !selected?.canTransform
  const marker = (i: number, p: { x: number; y: number }, cursor: string) => (
    <button
      key={i}
      data-handle={i}
      aria-label={
        (i === 4 ? t.transformPivot : i === 9 ? t.transformRotate : t.transformScale) + ' ' + i
      }
      disabled={disabled}
      style={{ left: p.x, top: p.y, cursor: disabled ? 'not-allowed' : cursor }}
      onPointerDown={(e) => {
        e.stopPropagation()
        pointer(e, i)
      }}
    />
  )
  const small = q && Math.min(length(sub(q[1], q[0])), length(sub(q[3], q[0]))) < 34
  const top = q && reference(q, 1)
  const rotation = top && q && sub(top, reference(q))
  return (
    <div
      className="move-surface"
      onWheel={(e) =>
        e.currentTarget
          .parentElement!.querySelector('canvas')!
          .dispatchEvent(new WheelEvent('wheel', e.nativeEvent))
      }
      onContextMenu={show}
      onPointerDown={(e) => {
        if (e.button === 0) pointer(e)
      }}
      style={{ cursor: move().dragging ? 'grabbing' : 'move' }}
    >
      {q && info && top && rotation && (
        <>
          <svg className="bbox" width="100%" height="100%">
            <polygon points={q.map((p) => p.x + ',' + p.y).join(' ')} />
            {q.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={17}
                fill="transparent"
                stroke="none"
                style={{ pointerEvents: 'all', cursor: 'crosshair' }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  pointer(e, 9)
                }}
              />
            ))}
          </svg>
          {handles
            .filter((i) => !small || i % 2 === 0)
            .map((i) => {
              const p = reference(q, i),
                dir = angle(sub(p, reference(q, 8 - i)))
              const cursor =
                ['ew', 'nwse', 'ns', 'nesw'][(Math.round(dir / 45) + 8) % 4] + '-resize'
              return marker(
                i,
                p,
                s?.mode === 'transformRotate'
                  ? 'crosshair'
                  : s?.mode === 'perspective' || s?.mode === 'distort'
                    ? 'move'
                    : cursor,
              )
            })}
          {marker(
            9,
            pt(
              top.x + (rotation.x * 27) / length(rotation),
              top.y + (rotation.y * 27) / length(rotation),
            ),
            'crosshair',
          )}
          {settings.showPivot && (!small || s) && marker(4, point(info.pivot), 'crosshair')}
        </>
      )}
      {guides?.x !== undefined && (
        <i
          className="smart-guide"
          style={{
            left: point(pt(guides.x, 0)).x,
            width: 1,
            height: '100%',
            background: settings.guideColor,
          }}
        />
      )}
      {guides?.y !== undefined && (
        <i
          className="smart-guide"
          style={{
            top: point(pt(0, guides.y)).y,
            height: 1,
            width: '100%',
            background: settings.guideColor,
          }}
        />
      )}
      {(readout || problem) && (
        <output role={problem ? 'alert' : undefined}>{problemText()}</output>
      )}
      {context &&
        createPortal(
          <div
            className="transform-context"
            style={{ left: context.x, top: context.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {context.items.map((i, j) => (
              <button
                key={j}
                disabled={i.disabled}
                onClick={() => {
                  set(undefined)
                  i.run?.()
                }}
              >
                {i.title ?? t[i.key]}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}

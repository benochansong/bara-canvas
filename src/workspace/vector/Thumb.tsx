import { useLayoutEffect, useRef, type DragEvent } from 'react'
import { Link2, Unlink2 } from 'lucide-react'
import { scan } from '../../engines/vector/raster'
import { type Vector, type Path, world, toggleLink } from '../../engines/vector/model'
import { scale, mul, identity, type Matrix } from '../../engines/transform/matrix'
import { type Tab, useWorkspace } from '../../stores/workspace'
import type { Layer } from '../../core/layer/model'
import { getTab } from '../../services/selection'
import { useText } from '../../i18n'
import {
  focus,
  transfer,
  supports,
  properties,
  useVector,
  vectorTarget,
} from '../../services/vectorEditor'
import { previewChain } from '../../services/relationships'
import { makeSelection } from '../../services/vectorJobs'
export function Mini({
  tab,
  path,
  m = identity,
  v,
  large = false,
}: {
  tab: Tab
  path: Path
  m?: Matrix
  v?: Vector
  large?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!,
      g = c.getContext('2d')!,
      w = c.width,
      h = c.height
    const a = scan(
      path,
      mul(scale(w / tab.doc.width, h / tab.doc.height), m),
      w,
      h,
      true,
      v?.empty === 'show',
    )
    const img = g.createImageData(w, h)
    for (let i = 0; i < a.length; i++) {
      const value = v?.inverted ? 255 - a[i]! : a[i]!
      img.data[4 * i] =
        img.data[4 * i + 1] =
        img.data[4 * i + 2] =
          255 - (v?.density ?? 1) * (255 - value)
      img.data[4 * i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }, [path, m, v, tab.doc.width, tab.doc.height])
  return <canvas ref={ref} width={large ? 208 : 48} height={large ? 96 : 32} className="vx-mini" />
}
let drag: { t: Tab; alt: boolean } | undefined
function clear() {
  document.querySelectorAll('[data-mask-drop]').forEach((n) => n.removeAttribute('data-mask-drop'))
}
export function vectorDrop(e: DragEvent, l: Layer, drop = false) {
  if (!drag) return false
  e.stopPropagation()
  e.preventDefault()
  const { t, alt } = drag,
    copy = alt || e.altKey,
    ok =
      t.doc === getTab()?.doc &&
      t.doc.activeLayerId !== l.id &&
      supports(t, l) &&
      (copy || supports(t))
  clear()
  if (drop) {
    drag = undefined
    if (ok) transfer(t, l.id, copy ? 'copy' : 'move')
  } else {
    e.dataTransfer.dropEffect = ok ? (copy ? 'copy' : 'move') : 'none'
    const row = e.currentTarget as HTMLElement
    row.dataset.maskDrop = !ok ? 'invalid' : l.vectorMask ? 'replace' : copy ? 'copy' : 'move'
    const list = row.closest('.layer-list')
    if (list) {
      const b = list.getBoundingClientRect()
      if (e.clientY < b.top + 22) list.scrollTop -= 20
      if (e.clientY > b.bottom - 22) list.scrollTop += 20
    }
  }
  return true
}
export function VectorThumb({ tab, l }: { tab: Tab; l: Layer }) {
  const t = useText(),
    s = useVector(),
    a = tab.doc.activeLayerId === l.id && vectorTarget(tab, s),
    v = l.vectorMask!
  const label = v.linked ? t.vxUnlink : t.vxLink
  function select(panel = false) {
    if (l.id !== tab.doc.activeLayerId || tab.selected.length !== 1)
      useWorkspace.getState().selectLayer(l.id)
    const dest = getTab()!
    focus(dest, 'mask', 'vxDirect', panel)
    return dest
  }
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        className="lm-link"
        aria-label={label}
        title={label}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.stopPropagation()
            e.currentTarget.click()
          }
        }}
        onClick={(e) => {
          e.stopPropagation()
          properties(select(), toggleLink(l, v), 'vxLink')
        }}
      >
        {v.linked ? <Link2 /> : <Unlink2 />}
      </span>
      <span
        role="button"
        tabIndex={0}
        className={'vx-thumb' + (a ? ' active' : '') + (v.enabled ? '' : ' lm-off')}
        title={t.vxVector}
        aria-label={t.vxVector}
        draggable
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.stopPropagation()
            select(true)
          }
        }}
        onDragStart={(e) => {
          e.stopPropagation()
          drag = { t: select(), alt: e.altKey }
          e.dataTransfer.effectAllowed = 'copyMove'
          e.dataTransfer.setData('application/x-bara-vector', v.id)
        }}
        onDragEnd={() => {
          drag = undefined
          clear()
        }}
        onClick={(e) => {
          e.stopPropagation()
          if (e.altKey && !e.ctrlKey && !e.metaKey) {
            if (tab.doc.activeLayerId !== l.id) useWorkspace.getState().selectLayer(l.id)
            previewChain(
              getTab()!,
              tab.clipPreview?.mode === 'cxVectorView' && tab.clipPreview.id === l.id
                ? undefined
                : 'cxVectorView',
            )
            return
          }
          const dest = select()
          if (e.shiftKey) properties(dest, { enabled: !v.enabled }, 'vxEnable')
          else if (e.ctrlKey || e.metaKey) makeSelection(dest, true)
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          select(true)
        }}
        onContextMenu={(e) => {
          e.stopPropagation()
          e.preventDefault()
          select(true)
        }}
      >
        <Mini tab={tab} path={v.path} m={world(l, v)} v={v} />
        <b>◇</b>
      </span>
    </>
  )
}

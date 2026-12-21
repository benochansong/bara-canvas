import { connectMagnetic } from '../../engines/magnetic/input'
import { renderer as magneticRenderer } from '../../engines/magnetic/draw'
import { MagneticNote } from '../magnetic/Note'
import { useLayoutEffect, useRef } from 'react'
import { useText } from '../../i18n'
import { useLasso } from '../../stores/lasso'
import { connect } from '../../engines/lasso/input'
import { renderer } from '../../engines/lasso/draw'
export default function Overlay() {
  const host = useRef<HTMLDivElement>(null),
    root = useRef<ShadowRoot | null>(null)
  const t = useText(),
    v = useLasso(),
    magnetic = v.options.type === 'lpMagnetic'
  useLayoutEffect(() => {
    const el = host.current!,
      shadow = root.current ?? (root.current = el.attachShadow({ mode: 'closed' }))
    const surface = document.createElement('canvas')
    surface.style.cssText = 'width:100%;height:100%;position:absolute;inset:0'
    const back = surface.cloneNode() as HTMLCanvasElement
    if (magnetic) shadow.appendChild(back)
    shadow.appendChild(surface)
    if (magnetic) {
      const view = magneticRenderer(surface.getContext('2d')!, back.getContext('2d')!)
      const off = connectMagnetic(el.parentElement!.querySelector('canvas')!, view)
      return () => {
        off()
        view.dispose()
        shadow.replaceChildren()
      }
    }
    const view = renderer(surface.getContext('2d')!)
    const off = connect(el.parentElement!.querySelector('canvas')!, view.draw)
    return () => {
      off()
      view.dispose()
      shadow.replaceChildren()
    }
  }, [magnetic])
  const note = v.busy
    ? t.selWork
    : v.error
      ? t[v.error]
      : v.replace
        ? t.lpDrawHint
        : v.path.closed
          ? t.lpEditorHint
          : ''
  return (
    <>
      <div
        ref={host}
        className="sel-ink lp-overlay"
        data-anchors={v.path.magnetic?.anchors.length ?? 0}
        data-auto={v.path.magnetic?.anchors.filter((a) => a.kind === 'auto').length ?? 0}
        data-live={!!v.mode}
        data-points={v.path.points.length}
        data-closed={v.path.closed}
        aria-hidden="true"
      />
      {magnetic ? (
        <MagneticNote />
      ) : (
        note && (
          <div role="status" className="sel-note lp-note">
            {note}
          </div>
        )
      )}
    </>
  )
}

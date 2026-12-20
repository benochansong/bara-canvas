import { useLayoutEffect, useRef } from 'react'
import { useText } from '../../i18n'
import { useLasso } from '../../stores/lasso'
import { connect } from '../../engines/lasso/input'
import { renderer } from '../../engines/lasso/draw'
export default function Overlay() {
  const host = useRef<HTMLDivElement>(null),
    root = useRef<ShadowRoot | null>(null)
  const t = useText(),
    v = useLasso()
  useLayoutEffect(() => {
    const el = host.current!,
      shadow = root.current ?? (root.current = el.attachShadow({ mode: 'closed' }))
    const surface = document.createElement('canvas')
    surface.style.cssText = 'width:100%;height:100%;position:absolute;inset:0'
    shadow.appendChild(surface)
    const view = renderer(surface.getContext('2d')!)
    const off = connect(el.parentElement!.querySelector('canvas')!, view.draw)
    return () => {
      off()
      view.dispose()
      shadow.replaceChildren()
    }
  }, [])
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
        data-live={!!v.mode}
        data-points={v.path.points.length}
        data-closed={v.path.closed}
        aria-hidden="true"
      />
      {note && (
        <div role="status" className="sel-note lp-note">
          {note}
        </div>
      )}
    </>
  )
}

import { useEffect } from 'react'
import { ArrowLeftRight, Contrast } from 'lucide-react'
import { useText } from '../../i18n'
import { useInk, swap, blackWhite, update } from '../../stores/brush'
import { useChroma } from '../../stores/chroma'
import { current, useWorkspace } from '../../stores/workspace'
import { Launch } from '../chroma/Picker'
import { Inspector } from '../chroma/Inspector'
import { Preferences } from '../chroma/Preferences'
const slots = ['foreground', 'background'] as const
export function Swatches() {
  const t = useText(),
    colors = useInk()
  return (
    <div className="ink-tools br-swatches">
      {slots.map((k) => (
        <button
          type="button"
          key={k}
          title={t[k]}
          aria-label={t[k]}
          style={{ backgroundColor: colors[k] }}
          onClick={() => update({ picker: k })}
        />
      ))}
      <button title={t.swapColors + ' · X'} aria-label={t.swapColors} onClick={swap}>
        <ArrowLeftRight />
      </button>
      <button title={t.brDefault + ' · D'} aria-label={t.brDefault} onClick={blackWhite}>
        <Contrast />
      </button>
    </div>
  )
}

export function Picker() {
  const inspector = useChroma((s) => s.inspector),
    preferences = useChroma((s) => s.preferences)
  const tab = useWorkspace((s) => (inspector || preferences ? current(s) : undefined))
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.shiftKey ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,select,textarea,[contenteditable]'))
      )
        return
      if (e.code === 'KeyX') swap()
      else if (e.code === 'KeyD') blackWhite()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  return (
    <>
      <Launch />
      {inspector && tab && <Inspector key={tab.session} tab={tab} />}
      {preferences && <Preferences key={tab?.session} tab={tab} />}
    </>
  )
}

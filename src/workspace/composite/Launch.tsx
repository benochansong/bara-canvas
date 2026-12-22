import { lazy, Suspense, useEffect } from 'react'
import { create } from 'zustand'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import type { Draft } from '../../engines/composite/model'
import { initial, read, session } from '../../services/composite'
import { errorMessage, notice } from '../../services/lifecycle'
const Studio = lazy(() => import('./Studio'))
type Action = 'cpStudio' | 'cpAlign' | 'cpBlend'
export type Start = { tab: Tab; draft: Draft; action: Action; edit: boolean }
const useStudio = create<{ start?: Start }>(() => ({}))
const close = () => useStudio.setState({ start: undefined })
function open(t: Tab, action: Action) {
  try {
    const old = session(t.doc)
    let draft: Draft | undefined
    if (old)
      try {
        draft = read(t.doc, old)
      } catch {
        notice(errorMessage(Error('cpMissing'), 'chMissing'))
      }
    useStudio.setState({
      start: { tab: t, draft: draft ?? initial(t, action === 'cpAlign'), action, edit: !!draft },
    })
  } catch (e) {
    notice(errorMessage(e, 'chError'))
  }
}
export function compositeMenu(t: Tab | undefined, edit: boolean) {
  const keys: Action[] = edit ? ['cpAlign', 'cpBlend'] : ['cpStudio']
  return keys.map((key, i) => ({
    key,
    divider: !i,
    disabled: !t || !!t.pending || !!t.solo,
    run: () => t && open(t, key),
  }))
}
export function CompositeDialogs() {
  const start = useStudio((s) => s.start),
    now = useWorkspace(current)
  const stale =
    !!start && (!now || now.session !== start.tab.session || now.stateId !== start.tab.stateId)
  useEffect(() => {
    if (stale) close()
  }, [stale])
  if (!start || stale) return null
  return (
    <Suspense>
      <Studio {...start} close={close} />
    </Suspense>
  )
}

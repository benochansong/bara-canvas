import { Component, useState, type ReactNode } from 'react'
import { useText } from '../i18n'
import { recordFault } from '../services/faults'
import { saveRecoveryCopies } from '../services/autosave'
import { useWorkspace } from '../stores/workspace'
import { cache } from '../engines/render/cache'
import { chooseLayout, studio } from '../workspace/layout/store'

function Restore({ retry }: { retry: () => void }) {
  const t = useText()
  const [message, set] = useState('')
  const dirty = useWorkspace((s) => s.tabs.some((tab) => tab.doc.dirty))
  return (
    <section className="restore" role="alert">
      <p>{t.panelCrash}</p>
      <button
        className="primary"
        onClick={() => {
          cache.clear()
          retry()
        }}
      >
        {t.retryPanel}
      </button>
      <button
        onClick={() => {
          chooseLayout(studio().data.active.id, true)
          retry()
        }}
      >
        {t.resetSpace}
      </button>
      {dirty && (
        <button
          onClick={async () => set((await saveRecoveryCopies()) ? t.backupDone : t.failedAuto)}
        >
          {t.backupNow}
        </button>
      )}
      <p>{message}</p>
    </section>
  )
}
export class Boundary extends Component<{ module: string; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    recordFault('panelCrash', this.props.module, error)
  }
  render() {
    return this.state.failed ? (
      <Restore retry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    )
  }
}

import { Component, useState, type ReactNode } from 'react'
import { useText } from '../i18n'
import { recordFault, recentFaults } from '../services/faults'
import { saveRecoveryCopies, skipRecovery } from '../services/autosave'
import { useWorkspace } from '../stores/workspace'
import { purgeCaches } from '../services/resources'
import { initial, setStudio } from '../workspace/layout/store'
import { baseline } from '../workspace/layout/storage'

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
          purgeCaches()
          retry()
        }}
      >
        {t.retryPanel}
      </button>
      <button
        onClick={() => {
          setStudio({ data: baseline(), hidden: false, mode: 'standard', sidesHidden: false })
          retry()
        }}
      >
        {t.qaDefault}
      </button>
      <button
        onClick={() => {
          setStudio({ data: initial().data })
          retry()
        }}
      >
        {t.qaPrevious}
      </button>
      <button
        onClick={() => {
          skipRecovery()
          retry()
        }}
      >
        {t.qaSkip}
      </button>
      <details>
        <summary>{t.qaDetails}</summary>
        {recentFaults()
          .slice(0, 4)
          .map((e, i) => (
            <p key={i}>
              {e.code} · {e.module} · {e.details}
            </p>
          ))}
      </details>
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

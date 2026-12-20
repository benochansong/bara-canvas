import { useEffect, useRef } from 'react'
import { status } from '../../services/lifecycle'
import { X, Plus } from 'lucide-react'
import { useWorkspace } from '../../stores/workspace'
import { useText } from '../../i18n'
import { percent } from '../../engines/render/coordinates'
export function Tabs({ create, close }: { create: () => void; close: (id: string) => void }) {
  const { tabs, activeId, activate } = useWorkspace()
  const t = useText()
  const selected = useRef<HTMLDivElement>(null)
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId])
  return (
    <div
      className="tabs"
      onWheel={(e) => {
        e.currentTarget.scrollLeft += e.deltaY
      }}
    >
      {tabs.map((tab) => {
        const { doc, view } = tab
        return (
          <div
            className={doc.id === activeId ? 'active' : ''}
            key={doc.id}
            ref={doc.id === activeId ? selected : null}
          >
            <button title={doc.name} onClick={() => activate(doc.id)}>
              <span>
                {doc.name}
                {tab.owner ? ' — ' + t.smartObject : ''}
              </span>
              {doc.dirty && <i aria-label={t.unsaved} />}
              <small>{percent(view.zoom)}</small>
              {(tab.owner || tab.recovered || tab.saving || tab.failed || doc.lastSavedAt) && (
                <small className="save-state">{t[status(tab)]}</small>
              )}
            </button>
            <button aria-label={t.close + ' ' + doc.name} onClick={() => close(doc.id)}>
              <X />
            </button>
          </div>
        )
      })}
      <button aria-label={t.newDoc} title={t.newDoc} onClick={create}>
        <Plus />
      </button>
    </div>
  )
}

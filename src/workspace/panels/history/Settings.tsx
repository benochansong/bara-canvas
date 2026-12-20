import { useState } from 'react'
import { useText } from '../../../i18n'
import {
  initial,
  configureHistory,
  useHistoryPrefs,
  budgets,
  sizes,
  type HistoryPreferences,
} from '../../../stores/history'
import { usage } from '../../../core/history/memory'
import type { Tab } from '../../../stores/workspace'

export function formatBytes(n: number) {
  return n < 1024
    ? n + ' B'
    : n < 1048576
      ? (n / 1024).toFixed(1) + ' KiB'
      : (n / 1048576).toFixed(1) + ' MiB'
}
export function HistorySettings({ dismiss }: { dismiss?: () => void }) {
  const t = useText(),
    prefs = useHistoryPrefs()
  const [values, update] = useState(prefs)
  const change = (v: Partial<HistoryPreferences>) => update({ ...values, ...v })
  const [custom, setCustom] = useState(![20, 50, 100, 200, 500].includes(values.steps))
  const lower = values.steps < prefs.steps || values.budget < prefs.budget
  return (
    <div className="history-prefs">
      <label className="setting">
        {t.historySteps}
        <select
          value={custom ? '' : values.steps}
          onChange={(e) => {
            setCustom(!e.target.value)
            if (e.target.value) change({ steps: +e.target.value })
          }}
        >
          {[20, 50, 100, 200, 500].map((n) => (
            <option key={n}>{n}</option>
          ))}
          <option value="">{t.customSteps}</option>
        </select>
      </label>
      {custom && (
        <label className="setting">
          {t.customSteps}
          <input
            type="number"
            min={1}
            max={1000}
            value={values.steps}
            onChange={(e) => change({ steps: +e.target.value })}
          />
        </label>
      )}
      <label className="setting">
        {t.historyBudget}
        <select value={values.budget} onChange={(e) => change({ budget: +e.target.value })}>
          {budgets.map((n) => (
            <option key={n} value={n}>
              {n} MiB
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        {t.thumb}
        <select value={values.thumb} onChange={(e) => change({ thumb: +e.target.value })}>
          {sizes.map((n) => (
            <option key={n} value={n}>
              {n} px
            </option>
          ))}
        </select>
      </label>
      {(
        ['coalesce', 'timestamps', 'marker', 'memory', 'confirm', 'patches', 'diagnostics'] as const
      ).map((k) => (
        <label key={k} className="setting">
          {
            t[
              k === 'memory'
                ? 'showMemory'
                : k === 'diagnostics'
                  ? 'historyDiagnostics'
                  : k === 'confirm'
                    ? 'confirmHistory'
                    : k
            ]
          }
          <input
            type="checkbox"
            checked={values[k]}
            onChange={(e) => change({ [k]: e.target.checked })}
          />
        </label>
      ))}
      {lower && <p className="warning">{t.limitWarning}</p>}
      <footer>
        <button
          onClick={() => {
            update(initial)
            setCustom(false)
          }}
        >
          {t.resetHistory}
        </button>
        <button
          className="primary"
          disabled={values.steps < 1 || values.steps > 1000 || !Number.isInteger(values.steps)}
          onClick={() => {
            if (lower && prefs.confirm && !confirm(t.limitWarning)) return
            configureHistory(values)
            dismiss?.()
          }}
        >
          {t.applyHistory}
        </button>
      </footer>
    </div>
  )
}
export function Diagnostics({ tab }: { tab: Tab }) {
  const t = useText(),
    m = usage(tab)
  const time = (v?: number) => (v === undefined ? '—' : v.toFixed(2) + ' ms')
  const state =
    tab.transaction === 'Active'
      ? t.sessionActive
      : tab.transaction === 'Committed'
        ? t.sessionDone
        : tab.transaction === 'Idle'
          ? t.sessionIdle
          : t.sessionFailed
  const rows = [
    [t.documentId, tab.doc.id],
    [t.stateId, tab.stateId],
    [t.savedId, tab.savedId ?? '—'],
    [t.historyEntries, tab.past.length + tab.future.length],
    [t.undo, tab.past.length],
    [t.redo, tab.future.length],
    [t.snapshots, tab.snapshots.length],
    [t.cursor, tab.past.length],
    [t.memoryUsage, formatBytes(m.bytes)],
    [t.retained, m.ids],
    [t.shared, m.shared],
    [t.transaction, state],
    [t.pending, Number(!!tab.pending)],
    [t.command, time(tab.timings.command)],
    [t.undo + ' · ms', time(tab.timings.undo)],
    [t.redo + ' · ms', time(tab.timings.redo)],
    [t.cleanups, tab.cleanups],
  ]
  return (
    <div className="history-metrics">
      {rows.map(([label, v]) => (
        <div className="setting" key={label}>
          <span>{label}</span>
          <code>{v}</code>
        </div>
      ))}
    </div>
  )
}

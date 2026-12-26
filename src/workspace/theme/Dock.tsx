import { openLut } from '../../services/luts'
import { openScope } from '../../services/scopes'
import { openGrade } from '../../services/grading'
import { current, useWorkspace } from '../../stores/workspace'
import { openTheme } from '../../services/themes'
import { useText } from '../../i18n'
import { hex } from '../../core/chroma/text'
import { Resolver } from '../../core/chroma/theme/graph'
import { Link2 } from 'lucide-react'
import { useLabel, pages } from './ui'
export function ThemeDock() {
  const tab = useWorkspace(current),
    t = useText(),
    label = useLabel()
  const b = tab?.doc.themeBook,
    r = b && new Resolver(b)
  return (
    <div style={{ padding: 6, display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
      <button disabled={!tab || !!tab.pending || !!tab.solo} onClick={() => openTheme()}>
        <Link2 size={13} /> {t.themeStudio}
      </button>
      <button disabled={!tab || !!tab.pending || !!tab.solo} onClick={() => openGrade()}>
        {t.gradeStudio}
      </button>
      <button disabled={!tab || !!tab.pending || !!tab.solo} onClick={() => openLut()}>
        {t.lutStudio}
      </button>
      <button disabled={!tab || !!tab.pending || !!tab.solo} onClick={openScope}>
        {t.scopeStudio}
      </button>
      <select
        style={{ maxWidth: '100%' }}
        aria-label={t.themeStudio}
        value=""
        disabled={!tab || !!tab.pending || !!tab.solo}
        onChange={(e) => openTheme(+e.target.value)}
      >
        <option value="">BARA CHROMA</option>
        {pages.map((p, i) => (
          <option key={p} value={i}>
            {label(i)}
          </option>
        ))}
      </select>
      {r &&
        b?.tokens
          .slice(0, 8)
          .map((v) => (
            <button
              title={v.name}
              aria-label={v.name}
              key={v.id}
              disabled={!!tab?.pending || !!tab?.solo}
              onClick={() => openTheme(0, v.id)}
              style={{ width: 19, height: 19, background: hex(r.resolve(v.id).color, true) }}
            />
          ))}
    </div>
  )
}

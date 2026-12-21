import { useText } from '../../i18n'
import { update, useQuick } from '../../stores/quick'
export function QuickProperties() {
  const t = useText(),
    v = useQuick()
  return (
    <>
      <strong>{t.quick}</strong>
      <span>
        {t.qsSize} {v.options.size} px · {t.qsHard} {v.options.hardness}%
      </span>
      <button onClick={() => update({ panel: 'qsSettings' })}>{t.qsSettings}</button>
    </>
  )
}

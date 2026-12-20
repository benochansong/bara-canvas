import { useImage } from '../../engines/image/controller'
import { useText } from '../../i18n'
export function Progress() {
  const t = useText(),
    { worker, fraction } = useImage()
  return worker ? (
    <div className="image-inline">
      {t.processingImage}
      <progress max="1" value={fraction} />
      {Math.round((fraction ?? 0) * 100)}%
    </div>
  ) : null
}
export function Failure() {
  const t = useText(),
    problem = useImage((s) => s.problem)
  return problem ? <p role="alert">{t[problem]}</p> : null
}

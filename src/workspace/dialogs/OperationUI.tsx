import { useImport } from '../../engines/file/importer'
import { useState } from 'react'
import { X } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { useOperation } from '../../services/lifecycle'
import { validName } from '../../engines/file/project/limits'
import { useLibrary } from '../../services/storage/library'

function DownloadName({ name, finish }: { name: string; finish: (answer: string | null) => void }) {
  const t = useText()
  const [value, set] = useState(name)
  const full = /\.bcanvas$/i.test(value) ? value : value + '.bcanvas'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (validName(full)) finish(full)
      }}
    >
      <label>
        {t.fileName}
        <input autoFocus value={value} onChange={(e) => set(e.target.value)} />
      </label>
      {!validName(full) && <p className="warning">{t.invalidName}</p>}
      <footer>
        <button type="button" onClick={() => finish(null)}>
          {t.cancel}
        </button>
        <button className="primary" disabled={!validName(full)}>
          {t.download}
        </button>
      </footer>
    </form>
  )
}
export function OperationUI() {
  const importing = useImport((s) => !!s.request)
  const { prompt, progress, notices, receipt } = useOperation()
  const errors = useLibrary((s) => s.errors)
  const t = useText()
  const cancel = () => prompt?.finish(null)
  const alerts = [...notices, ...errors.map((code) => t[code])]
  return (
    <>
      {prompt ? (
        <Dialog title={t[prompt.kind]} dismiss={cancel}>
          {prompt.kind === 'saveAs' ? (
            <DownloadName name={prompt.name} finish={prompt.finish} />
          ) : (
            <>
              <h3>{prompt.name}</h3>
              {prompt.kind === 'close' && <p>{t.saveQuestion}</p>}
              <footer>
                <button onClick={cancel}>{t.cancel}</button>
                {prompt.kind === 'close' && (
                  <button className="danger" onClick={() => prompt.finish('discard')}>
                    {t.dontSave}
                  </button>
                )}
                <button className="primary" onClick={() => prompt.finish('save')}>
                  {prompt.kind === 'downloadCheck' ? t.downloaded : t.save}
                </button>
              </footer>
            </>
          )}
        </Dialog>
      ) : (
        !importing &&
        progress && (
          <div className="file-progress" role="status">
            <span>{progress.name}</span>
            {t[progress.stage]}
            <progress />
            {progress.abort && <button onClick={progress.abort}>{t.cancel}</button>}
          </div>
        )
      )}
      {receipt && (
        <div role="status" className="file-receipt">
          {receipt}
        </div>
      )}
      {!!alerts.length && (
        <div className="toast" role="alert">
          <div>
            {alerts.map((message, i) => (
              <p key={i}>{message}</p>
            ))}
          </div>
          <button
            aria-label={t.close}
            onClick={() => {
              useOperation.setState({ notices: [] })
              useLibrary.setState({ errors: [] })
            }}
          >
            <X />
          </button>
        </div>
      )}
    </>
  )
}

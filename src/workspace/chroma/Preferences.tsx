import { useState, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { models, spaces } from '../../core/chroma/math'
import { base, changeSpace } from '../../core/chroma/profile'
import { sizes } from '../../core/chroma/config'
import { methods } from '../../core/chroma/mix'
import { library, configure, ui, type Prefs } from '../../stores/chroma'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { publish } from '../../services/smart'
import { composite } from '../../engines/render/compositor'
import { useText } from '../../i18n'
import { Mapping, Options, modelName, spaceName, useT } from './controls'
export function Preferences({ tab }: { tab?: Tab }) {
  const t = useT(),
    txt = useText(),
    ref = useRef<HTMLDialogElement>(null),
    preview = useRef<HTMLCanvasElement>(null)
  const [prefs, set] = useState(library().prefs),
    [failed, fail] = useState(false)
  const patch = (p: Partial<Prefs>) => set({ ...prefs, ...p })
  const profile = tab?.doc.chroma ?? base
  const [space, spaceSet] = useState(profile.space),
    [assign, assignSet] = useState(false),
    [data, dataSet] = useState(profile.interpretation === 'data')
  const close = () => ui({ preferences: false })
  const changed = profile.space !== space || data !== (profile.interpretation === 'data')
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (!tab || !preview.current) return
    const canvas = preview.current
    const id = requestAnimationFrame(() => {
      try {
        const g = canvas.getContext('2d')!,
          doc = tab.doc,
          k = Math.min(260 / doc.width, 146 / doc.height)
        canvas.width = Math.max(1, Math.round(doc.width * k))
        canvas.height = Math.max(1, Math.round(doc.height * k))
        g.scale(k, k)
        const next = data
          ? { ...profile, interpretation: 'data' as const }
          : changeSpace({ ...profile, interpretation: 'color' }, space, assign)
        composite(g, { ...doc, chroma: next })
        fail(false)
      } catch {
        fail(true)
      }
    })
    return () => cancelAnimationFrame(id)
  }, [tab, profile, assign, data, space])
  function apply() {
    try {
      if (tab && changed) {
        if (current(useWorkspace.getState())?.session !== tab.session) throw Error()
        const next = data
          ? { ...profile, interpretation: 'data' as const }
          : changeSpace({ ...profile, interpretation: 'color' }, space, assign)
        publish(
          tab,
          assign || data !== (profile.interpretation === 'data') ? 'chromaAssign' : 'chromaConvert',
          { ...tab.doc, chroma: { ...next, mapping: prefs.mapping } },
        )
      }
      configure(prefs)
      close()
    } catch {
      fail(true)
    }
  }
  return (
    <dialog ref={ref} className="bc bc-prefs" onCancel={close} aria-label={txt.chromaSettings}>
      <header>
        <b>
          BARA <em>CHROMA</em>
        </b>
        <span>{txt.chromaSettings}</span>
        <button onClick={close} title={t('Close', '닫기')}>
          <X />
        </button>
      </header>
      <div className="bc-columns">
        <section>
          <label>
            {t('Color model', '색상 모델')}
            <Options
              label={t('Color model', '색상 모델')}
              items={models}
              value={prefs.model}
              display={modelName}
              on={(model) => patch({ model })}
            />
          </label>
          <label>
            {t('Picker field', '선택기 필드')}
            <Options
              label={t('Picker field', '선택기 필드')}
              items={['hsv', 'hsl', 'lab', 'rgb', 'oklch'] as const}
              value={prefs.field}
              display={modelName}
              on={(field) => patch({ field })}
            />
          </label>
          <label>
            {t('Working RGB · Picker', '작업 RGB · 선택기')}
            <Options
              label={t('Working RGB', '작업 RGB')}
              items={spaces}
              value={prefs.space}
              display={(v) => spaceName[v]}
              on={(space) => patch({ space })}
            />
          </label>
          <label>
            {t('Gamut mapping', '색역 매핑')}
            <Mapping p={prefs} set={patch} />
          </label>
          <label>
            {t('Gradient interpolation', '그레이디언트 보간')}
            <Options
              label={t('Interpolation', '색상 보간')}
              items={methods}
              value={prefs.gradient}
              display={(m) => (m === 'linear' ? 'Linear RGB' : modelName(m))}
              on={(gradient) => patch({ gradient })}
            />
          </label>
          <label>
            {t('Sample size', '샘플링 크기')}
            <select
              value={prefs.sample.size}
              onChange={(e) =>
                patch({
                  sample: { ...prefs.sample, size: +e.target.value as Prefs['sample']['size'] },
                })
              }
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s} × {s}
                </option>
              ))}
            </select>
          </label>
          {(['limit', 'digits'] as const).map((k) => (
            <label key={k}>
              {k === 'limit'
                ? t('Color history limit', '최근 색상 수')
                : t('Decimal places', '소수 자릿수')}
              <input
                type="number"
                value={prefs[k]}
                min={k === 'limit' ? 1 : 0}
                max={k === 'limit' ? 500 : 8}
                onChange={(e) => patch({ [k]: +e.target.value })}
              />
            </label>
          ))}
          <label>
            {t('Embedded profile', '포함된 프로파일')}
            <Options
              label={t('Profile policy', '프로파일 정책')}
              value={prefs.profile}
              items={['browser', 'ask'] as const}
              display={(k) =>
                k === 'browser'
                  ? t('Browser decoder', '브라우저 디코더')
                  : t('Review on import', '열 때 확인')
              }
              on={(profile) => patch({ profile })}
            />
          </label>
          {(['warning', 'info', 'alpha'] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  t('Gamut warning', '색역 경고'),
                  t('Show color information', '색상 정보 표시'),
                  t('Include HEX alpha', 'HEX 알파 포함'),
                ][i]
              }
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={() => patch({ [k]: !prefs[k] })}
              />
            </label>
          ))}
        </section>
        <section>
          <strong>{t('Document · Working space', '문서 · 작업 색상 공간')}</strong>
          {tab ? (
            <>
              <small>
                {tab.doc.name} · {spaceName[profile.space]} · RGB 8
              </small>
              <div className="bc-proof">
                <canvas ref={preview} />
              </div>
              <label>
                {t('Data texture', '데이터 텍스처')}
                <input
                  type="checkbox"
                  checked={data}
                  onChange={() => {
                    spaceSet(profile.space)
                    dataSet(!data)
                  }}
                />
              </label>
              <select
                disabled={data}
                aria-label={t('Color operation', '색상 작업')}
                value={+assign}
                onChange={(e) => assignSet(!!+e.target.value)}
              >
                <option value={0}>{txt.chromaConvert}</option>
                <option value={1}>{txt.chromaAssign}</option>
              </select>
              <select
                disabled={data}
                aria-label={t('Document space', '문서 색상 공간')}
                value={space}
                onChange={(e) => spaceSet(e.target.value as typeof space)}
              >
                <option value="srgb">sRGB</option>
                <option value="linear-srgb">Linear sRGB</option>
              </select>
              <small>
                {data
                  ? t(
                      'Bypass color transforms. Use Texture Lab to keep hidden RGB.',
                      '색상 변환을 건너뜁니다. 숨은 RGB는 텍스처 랩에서 보존하세요.',
                    )
                  : assign
                    ? t(
                        'Keep numbers and change appearance.',
                        '수치를 유지하고 색상 해석을 변경합니다.',
                      )
                    : t(
                        'Convert composite values and keep appearance.',
                        '합성 결과의 수치를 변환해 표시 색상을 유지합니다.',
                      )}
              </small>
            </>
          ) : (
            <small>{t('Open a document first.', '먼저 문서를 여세요.')}</small>
          )}
          <small>
            {t(
              'Composite output · sRGB preview. Display P3 is available for numeric conversion. Embedded ICC is reported when detected. No ICC export.',
              '합성 결과 · sRGB 미리보기. Display P3은 수치 변환에 사용합니다. 감지된 ICC 정보를 표시하며 ICC 출력은 지원하지 않습니다.',
            )}
          </small>
          {failed && (
            <small role="alert">
              {t('Preview or operation unavailable', '미리보기 또는 적용 불가')}
            </small>
          )}
        </section>
      </div>
      <footer>
        <span />
        <button onClick={close}>{txt.cancel}</button>
        <button
          className="primary"
          disabled={
            failed ||
            !Number.isInteger(prefs.limit) ||
            prefs.limit < 1 ||
            prefs.limit > 500 ||
            !Number.isInteger(prefs.digits) ||
            prefs.digits < 0 ||
            prefs.digits > 8
          }
          onClick={apply}
        >
          {txt.brOK}
        </button>
      </footer>
    </dialog>
  )
}

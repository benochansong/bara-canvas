import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import type { Bounds } from '../../core/types/geometry'
import type { MenuItem } from '../menus/MenuBar'
import {
  useImage,
  openImage,
  setImage,
  finishCrop,
  work,
  type ImageDialog,
} from '../../engines/image/controller'
import { processStats } from '../../engines/image/processing'
import { rotateImage, type RotationFit } from '../../engines/image/geometry'
import { trimDefaults, trim, reveal, framed } from '../../engines/image/scan'
import { CropSettings } from '../tools/Crop'
import { Canvas } from '../viewport/Canvas'
import { Sizing, colors, fillColor, type Color } from './Sizing'
import { Batch } from './Batch'
import { Choice, Toggle, Num, Dimensions } from './Fields'
import { Failure, Progress } from './Work'
import './image.css'

export function imageMenus(tab?: Tab): MenuItem[] {
  const disabled = !tab || !!tab.pending
  return (
    ['size', 'canvasSize', 'rotateImage', 'trimImage', 'revealAll', 'processingInfo'] as const
  ).map((key) => ({
    key,
    disabled: disabled && key !== 'processingInfo',
    shortcut: key === 'size' ? 'Ctrl+Alt+I' : key === 'canvasSize' ? 'Ctrl+Alt+C' : undefined,
    run: () => openImage(key),
  }))
}
export function ImageDialogs({ tab }: { tab?: Tab }) {
  const t = useText(),
    { modal, next, crop, problem } = useImage()
  if (next)
    return (
      <Dialog title={t.crop} dismiss={() => setImage({ next: undefined })}>
        <p>{t.finishCrop}</p>
        <footer>
          <button onClick={() => setImage({ next: undefined })}>{t.continueEditing}</button>
          <button onClick={() => finishCrop(false)}>{t.cancelCrop}</button>
          <button className="primary" onClick={() => finishCrop(true)}>
            {t.applyCrop}
          </button>
        </footer>
      </Dialog>
    )
  if (!modal)
    return problem ? (
      <div className="toast" role="alert">
        <span>{t[problem]}</span>
        <button onClick={() => setImage({ problem: undefined })}>{t.close}</button>
      </div>
    ) : null
  if (modal === 'batchResize') return <Batch />
  if (modal === 'processingInfo')
    return (
      <Dialog title={t.processingInfo} dismiss={() => openImage()}>
        <pre>{JSON.stringify(processStats, null, 2)}</pre>
        <p>{t.filterHelp}</p>
      </Dialog>
    )
  if (!tab) return null
  if (modal === 'cropSettings') return crop ? <CropSettings s={crop} /> : null
  if (modal === 'size' || modal === 'canvasSize')
    return <Sizing key={modal} tab={tab} canvas={modal === 'canvasSize'} />
  return <More key={modal} tab={tab} mode={modal} />
}
function More({ tab, mode }: { tab: Tab; mode: ImageDialog }) {
  const t = useText(),
    busy = useImage((s) => !!s.worker)
  const [opts, change] = useState(trimDefaults),
    [hidden, include] = useState(false),
    [box, setBox] = useState<Bounds>()
  const [angle, setAngle] = useState(90),
    [fit, setFit] = useState<RotationFit>('expandFit'),
    [flip, setFlip] = useState<'flipX' | 'flipY'>()
  const [color, fill] = useState<Color>('transparent'),
    [hex, paint] = useState('#ffffff')
  const rotation = mode === 'rotateImage'
  let result
  try {
    result = rotation
      ? rotateImage(tab.doc, flip ? 0 : angle, fit, flip, fillColor(color, hex))
      : box
        ? framed(tab.doc, box)
        : undefined
  } catch {
    result = undefined
  }
  function scan() {
    setBox(undefined)
    void work(tab, async (signal, tick) => {
      const b =
        mode === 'trimImage'
          ? await trim(tab.doc, opts, signal, tick)
          : await reveal(tab.doc, hidden, signal, tick)
      signal.throwIfAborted()
      if (!b) throw Error('emptyTrim')
      framed(tab.doc, b)
      setBox(b)
    })
  }
  function edit(p: Partial<typeof opts>) {
    setBox(undefined)
    change({ ...opts, ...p })
  }
  return (
    <Dialog title={t[mode]} dismiss={busy ? undefined : () => openImage()}>
      <fieldset className="image-form" disabled={busy}>
        <div className="image-preview">
          <div className="size-preview">
            <Canvas session={'image-' + tab.session} doc={result ?? tab.doc} />
          </div>
          <Dimensions value={tab.doc} />
          {result ? (
            <strong>
              → <Dimensions value={result} />
            </strong>
          ) : rotation ? (
            <span role="alert">{t.tooLarge}</span>
          ) : null}
          <small>{t.canvasHelp}</small>
        </div>
        <div className="image-fields">
          {rotation ? (
            <>
              <div className="image-inline wrap">
                {(['rotateRight', 'rotateLeft', 'halfTurn', 'flipX', 'flipY'] as const).map((k) => (
                  <button
                    key={k}
                    aria-pressed={flip === k}
                    onClick={() => {
                      if (k === 'flipX' || k === 'flipY') setFlip(k)
                      else {
                        setFlip(undefined)
                        setAngle(k === 'rotateRight' ? 90 : k === 'rotateLeft' ? -90 : 180)
                      }
                    }}
                  >
                    {t[k]}
                  </button>
                ))}
              </div>
              <Num
                name="angleInput"
                value={flip ? 0 : angle}
                on={(v) => {
                  setFlip(undefined)
                  setAngle(v)
                }}
              />
              <Choice
                name="fitMode"
                value={fit}
                items={['expandFit', 'keepCanvas', 'validArea'] as const}
                on={setFit}
              />
              <Choice name="extensionColor" items={colors} value={color} on={fill} />
              {color === 'customColor' && (
                <input type="color" value={hex} onChange={(e) => paint(e.target.value)} />
              )}
            </>
          ) : mode === 'trimImage' ? (
            <>
              <Choice
                name="trimImage"
                items={['alphaTrim', 'topColor', 'bottomColor', 'customColor'] as const}
                value={opts.mode}
                on={(mode) => edit({ mode })}
              />
              {opts.mode === 'customColor' && (
                <input
                  type="color"
                  value={opts.color}
                  onChange={(e) => edit({ color: e.target.value })}
                />
              )}
              {opts.mode === 'alphaTrim' ? (
                <Num
                  name="minAlpha"
                  value={opts.threshold}
                  on={(n) => edit({ threshold: Math.max(1, Math.min(255, n)) })}
                />
              ) : (
                <Num
                  name="colorTolerance"
                  value={opts.tolerance}
                  on={(n) => edit({ tolerance: Math.max(0, Math.min(255, n)) })}
                />
              )}
              <Num
                name="paddingPx"
                value={opts.padding}
                on={(padding) => edit({ padding: Math.max(0, padding) })}
              />
              <div>{t.trimSides}</div>
              <div className="image-inline">
                {(['left', 'top', 'right', 'bottom'] as const).map((k, i) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={opts[k]}
                      onChange={() => edit({ [k]: !opts[k] })}
                    />
                    {'←↑→↓'[i]}
                  </label>
                ))}
              </div>
            </>
          ) : (
            <Toggle
              name="includeHidden"
              value={hidden}
              on={(v) => {
                setBox(undefined)
                include(v)
              }}
            />
          )}
          {!rotation && <button onClick={scan}>{t.previewSize}</button>}
        </div>
      </fieldset>
      <Progress />
      <Failure />
      <footer>
        <button onClick={() => (busy ? useImage.getState().worker?.abort() : openImage())}>
          {t.cancel}
        </button>
        <button
          className="primary"
          disabled={busy || !result}
          onClick={() => {
            const doc = result
            if (doc)
              void work(tab, async () => ({
                doc,
                action: rotation
                  ? flip
                    ? 'flipCanvas'
                    : 'rotateImage'
                  : mode === 'trimImage'
                    ? 'trimImage'
                    : 'revealAll',
              }))
          }}
        >
          {t.applySize}
        </button>
      </footer>
    </Dialog>
  )
}

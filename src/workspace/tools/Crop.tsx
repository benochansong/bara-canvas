import { Check, X, RotateCcw, Settings2, ArrowLeftRight } from 'lucide-react'
import { useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { Dialog } from '../../components/Dialog'
import { Canvas } from '../viewport/Canvas'
import { angle, basis, handles, project, reference, sub } from '../../engines/transform/matrix'
import { screenPoint } from '../../engines/render/coordinates'
import { angleBox, cropPointer, gridPaths } from '../../engines/image/cropGesture'
import { cropSize } from '../../engines/image/geometry'
import {
  cropQuad,
  updateCrop,
  output,
  finishCrop,
  initialCrop,
  swap,
  setRatio,
  openImage,
  grids,
  cropPreview,
  type CropState,
} from '../../engines/image/controller'
import {
  fromPixels,
  ratios,
  ratioValue,
  resizeAxis,
  units,
  toPixels,
} from '../../engines/image/units'
import type { Size } from '../../core/types/geometry'
import { Num, Choice, Toggle, Dimensions } from '../dialogs/Fields'

function grid(s: CropState) {
  return <Choice name="cropGrid" value={s.grid} items={grids} on={(grid) => updateCrop({ grid })} />
}
function fixed(s: CropState) {
  return (
    <Toggle
      name="fixedOutput"
      value={s.fixed}
      on={(fixed) => updateCrop({ fixed, output: cropSize(cropQuad(s)) })}
    />
  )
}
function sizeInputs(s: CropState) {
  const doc = s.tab.doc
  return (['width', 'height'] as const).map((axis) => (
    <Num
      key={axis}
      name={axis}
      id={'output-' + axis}
      value={fromPixels(s.output[axis], s.unit, s.ppi, doc[axis])}
      on={(v) =>
        updateCrop({
          output: resizeAxis(s.output, axis, toPixels(v, s.unit, s.ppi, doc[axis]), s.lock),
        })
      }
    />
  ))
}
export function CropOptions({ s }: { s: CropState }) {
  const t = useText()
  return (
    <div className="options move-options crop-options">
      <div className="number-strip">
        <Choice
          name="aspect"
          items={ratios}
          value={s.ratioName}
          on={(k) => setRatio(s, k, ratioValue(k, s.tab.doc, s.custom))}
          disabled={!!s.quad}
        />
        {s.ratioName === 'customRatio' &&
          (['width', 'height'] as const).map((axis) => (
            <Num
              key={axis}
              name={axis}
              value={s.custom[axis]}
              on={(v) => {
                if (v > 0) {
                  const custom = { ...s.custom, [axis]: v }
                  setRatio(s, 'customRatio', custom.width / custom.height)
                  updateCrop({ custom })
                }
              }}
            />
          ))}
        <button title={t.swapSize} aria-label={t.swapSize} onClick={() => swap(s)}>
          <ArrowLeftRight />
        </button>
        {fixed(s)}
        {s.fixed && sizeInputs(s)}
        <button
          aria-pressed={s.straight}
          onClick={() => updateCrop({ straight: !s.straight, quad: undefined })}
        >
          {t.straighten}
        </button>
        <button
          aria-pressed={!!s.quad}
          onClick={() =>
            updateCrop({
              quad: s.quad ? undefined : cropQuad(s),
              straight: false,
              straightened: false,
              lock: 0,
              ratioName: 'freeRatio',
            })
          }
        >
          {t.perspectiveCrop}
        </button>
        {grid(s)}
        <button
          aria-label={t.cropSettings}
          title={t.cropSettings}
          onClick={() => openImage('cropSettings')}
        >
          <Settings2 />
        </button>
      </div>
      <button
        aria-label={t.resetSize}
        title={t.resetSize}
        onClick={() => updateCrop({ ...initialCrop(s.tab), quad: undefined, line: undefined })}
      >
        <RotateCcw />
      </button>
      <button aria-label={t.cancelCrop} title={t.cancelCrop} onClick={() => finishCrop(false)}>
        <X />
      </button>
      <button
        className="primary"
        aria-label={t.applyCrop}
        title={t.applyCrop}
        disabled={!cropPreview(s)}
        onClick={() => finishCrop(true)}
      >
        <Check />
      </button>
    </div>
  )
}
export function CropFields({ s }: { s: CropState }) {
  const t = useText()
  const form = (axis: keyof Size) => updateDimension(axis)
  function updateDimension(axis: keyof Size) {
    return (
      <Num
        name={axis}
        id={'crop-' + axis}
        value={s.box[axis]}
        on={(v) => {
          if (v > 0) updateCrop({ box: { ...s.box, ...resizeAxis(s.box, axis, v, s.lock) } })
        }}
      />
    )
  }
  return (
    <>
      {!s.quad ? (
        <>
          {(['x', 'y'] as const).map((axis) => (
            <Num
              key={axis}
              label={axis.toUpperCase()}
              id={'crop-' + axis}
              value={s.box[axis]}
              on={(v) => updateCrop({ box: { ...s.box, [axis]: v } })}
            />
          ))}
          {form('width')}
          {form('height')}
          <Num
            name="angleInput"
            id="crop-angle"
            value={s.angle}
            on={(angle) => updateCrop({ angle, box: s.straightened ? angleBox(s, angle) : s.box })}
          />
        </>
      ) : (
        s.quad.flatMap((p, i) =>
          (['x', 'y'] as const).map((k) => (
            <Num
              key={i + k}
              label={i + 1 + k}
              id={'crop-' + i + k}
              value={p[k]}
              on={(v) => {
                const quad = structuredClone(s.quad!)
                quad[i]![k] = v
                if (cropPreview({ ...s, quad })) updateCrop({ quad })
              }}
            />
          )),
        )
      )}
      <span>
        {s.quad && !s.fixed ? t.estimateSize : t.outputSize} <Dimensions value={output(s)} />
      </span>
    </>
  )
}
export function CropSettings({ s }: { s: CropState }) {
  const t = useText()
  const result = cropPreview(s)
  const changePPI = (ppi: number) =>
    updateCrop({
      ppi,
      output:
        s.unit !== 'px' && s.unit !== 'percentUnit' && s.ppi > 0
          ? { width: (s.output.width * ppi) / s.ppi, height: (s.output.height * ppi) / s.ppi }
          : s.output,
    })
  return (
    <Dialog title={t.cropSettings} dismiss={() => openImage()}>
      <div className="image-form crop-config">
        <div className="image-fields">
          <CropFields s={s} />
          {fixed(s)}
          {s.fixed && (
            <>
              {sizeInputs(s)}
              <Choice
                name="unitChoice"
                items={units}
                value={s.unit}
                on={(unit) => updateCrop({ unit })}
              />
              <Num name="resolution" value={s.ppi} on={changePPI} />
              <Choice
                name="transformQuality"
                items={['automatic', 'nearest', 'bilinear', 'highQuality'] as const}
                value={s.method ?? 'automatic'}
                on={(method) => updateCrop({ method })}
              />
            </>
          )}
          <Toggle
            name="verticalLine"
            value={s.vertical}
            on={(vertical) => updateCrop({ vertical })}
          />
          <Choice
            name="straighten"
            value={s.rotationFit}
            items={['expandFit', 'validArea', 'originalRatio', 'keepCanvas'] as const}
            on={(rotationFit) =>
              updateCrop({
                rotationFit,
                box: s.straightened ? angleBox(s, s.angle, rotationFit) : s.box,
              })
            }
          />
        </div>
        <div className="image-fields">
          <div className="size-preview">
            {result ? <Canvas session={s.id} doc={result} /> : t.badCrop}
          </div>
          {grid(s)}
          <Num
            name="gridCount"
            value={s.divisions}
            on={(v) => updateCrop({ divisions: Math.max(2, Math.min(40, Math.round(v))) })}
          />
          <label>
            {t.guideColor}
            <input
              type="color"
              value={s.guides}
              onChange={(e) => updateCrop({ guides: e.target.value })}
            />
          </label>
          <label>
            {t.shieldColor}
            <input
              type="color"
              value={s.color}
              onChange={(e) => updateCrop({ color: e.target.value })}
            />
          </label>
          <Num
            name="shield"
            value={s.opacity}
            on={(v) => updateCrop({ opacity: Math.max(0, Math.min(100, v)) })}
          />
          <Toggle name="hideOutside" value={s.hide} on={(hide) => updateCrop({ hide })} />
          <Toggle name="showCenter" value={s.center} on={(center) => updateCrop({ center })} />
          <Toggle name="showMeasure" value={s.measure} on={(measure) => updateCrop({ measure })} />
          <label>
            <input type="checkbox" disabled />
            {t.deletePixels}
          </label>
        </div>
      </div>
      <footer>
        <button onClick={() => openImage()}>{t.close}</button>
      </footer>
    </Dialog>
  )
}
export function CropOverlay({ s, tab }: { s: CropState; tab: Tab }) {
  const t = useText(),
    area = useWorkspace((v) => v.area)
  const show = (p: { x: number; y: number }) => screenPoint(p, tab.doc, area, tab.view)
  const q = cropQuad(s),
    shape = q.map(show),
    to = output(s),
    source = cropSize(q)
  const path = shape.map((p) => p.x + ',' + p.y).join(' ')
  const matrix = basis(q),
    center = show(reference(q)),
    top = show(reference(q, 1)),
    dir = sub(top, center)
  const length = Math.hypot(dir.x, dir.y) || 1
  return (
    <div
      className="move-surface crop-surface"
      onWheel={(e) =>
        e.currentTarget
          .parentElement!.querySelector('canvas')!
          .dispatchEvent(new WheelEvent('wheel', e.nativeEvent))
      }
      onPointerDown={(e) => cropPointer(e, -1)}
    >
      <svg width="100%" height="100%">
        <path
          fillRule="evenodd"
          d={'M0 0H' + area.width + 'V' + area.height + 'H0ZM' + path + 'Z'}
          fill={s.color}
          opacity={s.hide ? 1 : s.opacity / 100}
        />
        <polygon
          points={path}
          stroke="white"
          strokeWidth="1.5"
          fill="transparent"
          className="crop-outline"
          onPointerDown={(e) => cropPointer(e, e.ctrlKey || e.metaKey ? -1 : 4)}
          onDoubleClick={() => {
            if (!s.straight) finishCrop(true)
          }}
        />
        <g stroke={s.guides} className="crop-lines" pointerEvents="none">
          {gridPaths(s).map((line, i) => (
            <polyline
              fill="none"
              key={i}
              points={line
                .map((p) => {
                  const r = show(project(matrix, p))
                  return r.x + ',' + r.y
                })
                .join(' ')}
            />
          ))}
          {s.center && (
            <path
              d={
                'M' +
                (center.x - 6) +
                ' ' +
                center.y +
                'h12M' +
                center.x +
                ' ' +
                (center.y - 6) +
                'v12'
              }
            />
          )}
          {s.line && (
            <line
              x1={show(s.line[0]).x}
              y1={show(s.line[0]).y}
              x2={show(s.line[1]).x}
              y2={show(s.line[1]).y}
              strokeWidth="2"
            />
          )}
        </g>
      </svg>
      {!s.straight &&
        [...handles, ...(s.quad ? [] : [9])]
          .filter((i) => !s.quad || i % 2 === 0)
          .map((i) => {
            const p =
              i === 9
                ? { x: top.x + (dir.x * 26) / length, y: top.y + (dir.y * 26) / length }
                : show(reference(q, i))
            const cursor =
              ['ew', 'nwse', 'ns', 'nesw'][(Math.round(angle(sub(p, center)) / 45) + 8) % 4] +
              '-resize'
            return (
              <button
                key={i}
                data-crop={i}
                aria-label={t.crop + ' ' + i}
                style={{
                  left: p.x,
                  top: p.y,
                  cursor: i === 9 ? 'crosshair' : s.quad ? 'move' : cursor,
                }}
                onPointerDown={(e) => cropPointer(e, i)}
              />
            )
          })}
      {s.quad && (
        <div className="crop-mini">
          <Canvas session={s.id} doc={cropPreview(s) ?? s.tab.doc} />
        </div>
      )}
      {(s.measure || s.straight) && (
        <output>
          {s.straight ? (
            t.straightenHint
          ) : (
            <>
              <Dimensions value={source} /> · {+s.angle.toFixed(2)}° →{' '}
              {s.quad && !s.fixed ? t.estimateSize : ''} <Dimensions value={to} />{' '}
              {to.width > source.width || to.height > source.height ? t.upscaleImage : ''}
            </>
          )}
        </output>
      )}
    </div>
  )
}

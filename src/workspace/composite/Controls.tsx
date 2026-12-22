import { useRef, useState } from 'react'
import { useLang, download, Num, Toggle } from '../channels/ui'
import { presets, parse, encode, type Preset } from '../../engines/composite/presets'
import {
  matching,
  projections,
  clones,
  modes,
  alignment,
  views,
  type Options,
} from '../../engines/composite/model'
const lang: Record<string, string> = {
  autoBlend: '자동 혼합',
  panorama: '파노라마',
  focusStack: '초점 합성',
  exposureFusion: '노출 융합',
  manual: '수동 합성',
  seamlessClone: '자연스러운 복제 합성',
  auto: '자동',
  translation: '평행 이동',
  similarity: '이동·회전·균일 배율',
  affine: '아핀',
  perspective: '원근',
  planar: '평면형',
  cylindrical: '원통형',
  spherical: '구면형',
  off: '끄기',
  statistics: 'RGB 통계',
  luminance: '명도',
  rgb: 'RGB',
  red: '빨강',
  green: '초록',
  blue: '파랑',
  normal: '원본 그레이디언트',
  mixed: '혼합 그레이디언트',
  transfer: '색상 전달',
  alpha: '알파 혼합',
  composite: '합성 결과',
  reference: '기준 이미지',
  source: '선택 소스',
  difference: '차이',
  overlay: '겹쳐 보기',
  split: '분할',
  checker: '체크무늬',
  flicker: '교차 비교',
  seam: '합성 경계',
  focus: '초점 지도',
  index: '소스 지도',
  confidence: '신뢰도',
  weights: '가중치',
  ghost: '이중 이미지',
  mask: '마스크',
  depth: '깊이 맵',
  black: '검정',
  white: '흰색',
  defringe: '색 번짐 제거',
  pan: '이동',
  pin: '모서리 고정',
  prefer: '소스 우선',
  exclude: '소스 제외',
  restore: '자동 복원',
  near: '가깝게',
  far: '멀게',
  sample: '중성 회색',
  edit: '수동 수정',
  group: '편집 가능한 그룹',
  document: '새 문서',
  update: '그룹 갱신',
  layer: '새 레이어',
}
const en: Record<string, string> = {
  autoBlend: 'Auto Blend',
  focusStack: 'Focus Stacking',
  exposureFusion: 'Exposure Fusion',
  seamlessClone: 'Seamless Cloning',
  rgb: 'RGB',
  focus: 'Focus Map',
  index: 'Source Index',
  weights: 'Weight Map',
  ghost: 'Ghost Mask',
  pin: 'Corner Pin',
  prefer: 'Prefer source',
  exclude: 'Exclude source',
  restore: 'Restore automatic',
  sample: 'Neutral gray',
  group: 'Editable group',
  document: 'New document',
  update: 'Update group',
  layer: 'New layer',
}
export function Choice<T extends string>({
  title,
  value,
  items,
  on,
}: {
  title: string
  value: T
  items: readonly T[]
  on: (x: T) => void
}) {
  const l = useLang()
  return (
    <label>
      {title}
      <select value={value} aria-label={title} onChange={(e) => on(e.target.value as T)}>
        {items.map((x) => (
          <option key={x} value={x}>
            {l(en[x] ?? x[0]!.toUpperCase() + x.slice(1), lang[x] ?? x)}
          </option>
        ))}
      </select>
    </label>
  )
}
export { alignment, views }
type Props = { v: Options; set: (p: Partial<Options>) => void }
const key = 'bara.composite.1'
export function Library({ v, set }: Props) {
  const l = useLang(),
    [items, save] = useState<Preset[]>(() => {
      try {
        return parse(localStorage.getItem(key) ?? '')
      } catch {
        return []
      }
    })
  const [name, rename] = useState(''),
    [current, pick] = useState(-1),
    [error, warn] = useState(false),
    file = useRef<HTMLInputElement>(null)
  const index = current - presets.length
  function write(a: Preset[]) {
    try {
      if (a.length) localStorage.setItem(key, encode(a))
      else localStorage.removeItem(key)
      save(a)
      warn(false)
      pick(-1)
    } catch {
      warn(true)
    }
  }
  const change = (p: Options) => set({ ...p, manualCrop: p.manualCrop })
  return (
    <details>
      <summary>
        {l('Presets', '프리셋')} · 30 + {items.length}
      </summary>
      <select
        aria-label={l('Presets', '프리셋')}
        value={current}
        onChange={(e) => {
          const i = +e.target.value,
            a = [...presets, ...items][i]!
          pick(i)
          rename(a.name)
          change(a.value)
        }}
      >
        <option value={-1} disabled>
          {l('Select preset', '프리셋 선택')}
        </option>
        {presets.map((a, i) => (
          <option key={i} value={i}>
            {l(a.name, a.ko)}
          </option>
        ))}
        {items.map((a, i) => (
          <option key={i} value={i + 30}>
            {a.name}
          </option>
        ))}
      </select>
      <p>
        {l(
          'Align overlapping views first. For placement use a cutout and pin four corners. Haze uses a gradient unless you provide depth.',
          '겹친 사진은 정렬하고, 배치는 배경을 제거한 소스의 네 모서리를 지정하세요. 깊이 맵이 없으면 안개에 그레이디언트를 씁니다.',
        )}
      </p>
      <input
        aria-label={l('Name', '이름')}
        maxLength={90}
        value={name}
        placeholder={l('Preset name', '프리셋 이름')}
        onChange={(e) => rename(e.target.value)}
      />
      <div className="ch-grid">
        <button disabled={!name.trim()} onClick={() => write([...items, { name, value: v }])}>
          {l('Save', '저장')}
        </button>
        <button
          disabled={index < 0 || !name.trim()}
          onClick={() => write(items.map((a, i) => (i === index ? { ...a, name } : a)))}
        >
          {l('Rename', '이름 변경')}
        </button>
        <button
          disabled={current < 0}
          onClick={() => write([...items, { name: name + ' 2', value: v }])}
        >
          {l('Duplicate', '복제')}
        </button>
        <button disabled={index < 0} onClick={() => write(items.filter((_, i) => i !== index))}>
          {l('Delete', '삭제')}
        </button>
        <button onClick={() => file.current?.click()}>{l('Import', '가져오기')}</button>
        <button
          onClick={() =>
            download(
              new TextEncoder().encode(encode([{ name: name || 'Composite', value: v }])),
              'Studio.bcomposite',
            )
          }
        >
          {l('Export', '내보내기')}
        </button>
        <button
          disabled={!items.length}
          onClick={() => download(new TextEncoder().encode(encode(items)), 'Studio.bcompositepack')}
        >
          {l('Export all', '전체 내보내기')}
        </button>
        <button
          onClick={() => {
            pick(-1)
            change(presets[0]!.value)
            rename('')
          }}
        >
          {l('Restore first preset', '첫 프리셋 복원')}
        </button>
      </div>
      <input
        ref={file}
        hidden
        type="file"
        accept=".bcomposite,.bcompositepack"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f)
            try {
              if (f.size > 1048576) throw Error()
              write([...items, ...parse(await f.text())])
            } catch {
              warn(true)
            }
        }}
      />
      {error && (
        <p role="alert">
          {l('Invalid preset or storage limit', '프리셋 형식 또는 저장 한도 오류')}
        </p>
      )}
    </details>
  )
}
type NumberKey = { [K in keyof Options]-?: Options[K] extends number ? K : never }[keyof Options]
export function Settings({
  v,
  set,
  depth,
  align,
  transform,
}: { depth: React.ReactNode; align: React.ReactNode; transform: React.ReactNode } & Props) {
  const l = useLang()
  function slider(k: NumberKey, title: string, ko: string, min = 0, max = 1, step = 0.01) {
    return (
      <Num
        label={l(title, ko)}
        n={v[k]}
        min={min}
        max={max}
        step={step}
        range
        on={(x) => set({ [k]: x })}
      />
    )
  }
  const color = (k: 'hazeColor' | 'shadowColor', name: string) => (
    <label>
      {name}
      <input type="color" value={v[k]} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  )
  const manual = v.mode === 'manual',
    clone = v.mode === 'seamlessClone',
    focus = v.mode === 'focusStack',
    fusion = v.mode === 'exposureFusion'
  return (
    <>
      <Choice
        title={l('Composite mode', '합성 방식')}
        items={modes}
        value={v.mode}
        on={(mode) => set({ mode })}
      />
      <Library v={v} set={set} />
      {align}
      {transform}
      <details>
        <summary>{l('Projection & canvas', '투영 및 캔버스')}</summary>
        <Choice
          title={l('Projection', '투영')}
          items={projections}
          value={v.projection}
          on={(projection) => set({ projection })}
        />
        {v.projection !== 'planar' && (
          <>
            {slider('fov', 'Field of view °', '화각 °', 10, 160, 1)}
            {slider('centerX', 'Center X', '중심 X')}
            {slider('centerY', 'Center Y', '중심 Y')}
          </>
        )}
        {slider('horizon', 'Horizon °', '수평선 °', -180, 180, 0.1)}
        <div className="ch-grid">
          {(['offsetX', 'offsetY'] as const).map((k) => (
            <Num
              key={k}
              label={l('Offset ', '오프셋 ') + k.at(-1)}
              n={v[k]}
              min={-32768}
              max={32768}
              on={(x) => set({ [k]: x })}
            />
          ))}
        </div>
        <Toggle
          title={l('Fit all images', '모든 이미지 포함')}
          value={v.fit}
          on={(fit) => set({ fit, manualCrop: undefined })}
        />
        <Toggle
          title={l('Auto crop opaque area', '불투명 영역 자동 자르기')}
          value={v.crop}
          on={(crop) => set({ crop })}
        />
        <Toggle
          title={l('Manual crop', '수동 자르기')}
          value={!!v.manualCrop}
          on={(a) => set({ manualCrop: a ? { x: 0, y: 0, width: 1024, height: 768 } : undefined })}
        />
        {v.manualCrop && (
          <div className="ch-grid">
            {(['x', 'y', 'width', 'height'] as const).map((k, i) => (
              <Num
                key={k}
                label={l(k, ['X', 'Y', '너비', '높이'][i])}
                min={i < 2 ? -32768 : 1}
                max={8192}
                n={v.manualCrop![k]}
                on={(x) => set({ manualCrop: { ...v.manualCrop!, [k]: x } })}
              />
            ))}
          </div>
        )}
        {slider('resolution', 'Output scale', '출력 배율', 0.05, 4)}
      </details>
      {clone && (
        <>
          <h4>{l('Seamless Cloning', '자연스러운 복제 합성')}</h4>
          <Choice
            title={l('Method', '방식')}
            value={v.clone}
            items={clones}
            on={(clone) => set({ clone })}
          />
          {slider('strength', 'Strength', '강도')}
          {v.clone !== 'alpha' && (
            <>
              {slider('iterations', 'Iterations', '반복 횟수', 1, 2000, 1)}
              {slider('colorKeep', 'Color preservation', '색상 보존')}
            </>
          )}
        </>
      )}
      {!clone && !manual && (
        <>
          <h4>
            {focus
              ? l('Focus Map', '초점 지도')
              : fusion
                ? l('Exposure Fusion · SDR', '노출 융합 · SDR')
                : l('Multi-Band Blending', '다중 주파수 혼합')}
          </h4>
          {focus && (
            <>
              {slider('radius', 'Detection radius', '검출 반경', 1, 50, 1)}
              {slider('sensitivity', 'Sensitivity', '민감도', 0.1, 8)}
              {slider('noise', 'Noise suppression', '노이즈 억제')}
            </>
          )}
          {fusion && (
            <>
              {slider('contrast', 'Local contrast', '국부 대비', 0, 4)}
              {slider('saturation', 'Saturation', '채도', 0, 4)}
              {slider('exposed', 'Well-exposedness', '적정 노출', 0, 4)}
              {slider('high', 'Highlights', '밝은 영역', 0, 4)}
              {slider('low', 'Shadows', '어두운 영역', 0, 4)}
            </>
          )}
          {!focus && !fusion && (
            <>
              <Toggle
                title={l('Optimize seams', '경계 최적화')}
                value={v.seam}
                on={(seam) => set({ seam })}
              />
              {v.seam && slider('width', 'Blend width', '혼합 너비', 0, 128, 1)}
            </>
          )}
          {slider('levels', 'Pyramid levels', '피라미드 단계', 0, 8, 1)}
          {!!v.levels && slider('detail', 'Detail preservation', '세부 보존')}
          <details>
            <summary>{l('Deghosting', '이중 이미지 완화')}</summary>
            {slider('ghost', 'Reference priority', '기준 우선도')}
            {slider('threshold', 'Threshold', '임계값', 0.01)}
            {slider('soft', 'Feather', '페더', 0, 64, 1)}
          </details>
        </>
      )}
      <details>
        <summary>{l('Color & white balance', '색상 및 화이트 밸런스')}</summary>
        <Choice
          title={l('Color matching', '색상 일치')}
          items={matching}
          value={v.match}
          on={(match) => set({ match })}
        />
        {slider('amount', 'Match strength', '일치 강도')}
        {slider('protect', 'Protect extremes', '명암 양끝 보호')}
        {slider('skin', 'Protect warm skin tones', '따뜻한 피부색 보호')}
        {slider('chroma', 'Color intensity', '색상 강도', 0, 2)}
        {slider('neutral', 'Gray world', '회색 평균 중화')}
        {slider('temp', 'Relative warmth', '상대 색온도', -1)}
        {slider('tint', 'Tint', '색조', -1)}
        <Toggle
          title={l('Preserve luminance', '휘도 유지')}
          value={v.preserve}
          on={(preserve) => set({ preserve })}
        />
      </details>
      <details>
        <summary>{l('Lighting · 2D', '조명 일치 · 2D')}</summary>
        {slider('light', 'Match low frequencies', '저주파 밝기 일치')}
        {slider('ev', 'Exposure · EV', '노출 · EV', -4, 4)}
        {slider('shadow', 'Shadows', '어두운 영역', -1)}
        {slider('highlight', 'Highlights', '밝은 영역', -1)}
        {slider('direction', 'Direction °', '방향 °', -180, 180, 1)}
        {slider('gradient', 'Gradient', '그레이디언트', -1)}
        {slider('rim', 'Edge light', '가장자리 빛', -1)}
      </details>
      <details>
        <summary>{l('Edge & texture', '경계 및 질감')}</summary>
        {slider('feather', 'Feather', '페더', 0, 128, 0.1)}
        {slider('shift', 'Edge shift', '경계 이동', -24, 24, 0.1)}
        {slider('edgeContrast', 'Edge contrast', '경계 대비', 0.1, 4)}
        <Choice
          title={l('Remove matte', '매트 제거')}
          items={['off', 'white', 'black', 'defringe'] as const}
          value={v.matte}
          on={(matte) => set({ matte })}
        />
        {slider('clean', 'Decontamination', '색상 오염 제거')}
        {slider('texture', 'Match grain & detail', '입자감·선명도 일치')}
        {slider('grain', 'Grain', '입자감', 0, 40, 0.1)}
        {slider('seed', 'Seed', '시드', 0, 1000000, 1)}
        <Toggle
          title={l('Monochromatic', '단색 입자')}
          on={(mono) => set({ mono })}
          value={v.mono}
        />
        {slider('sharpen', 'Blur / sharpen', '흐림 / 선명', -1, 3)}
        {slider('size', 'Radius', '반경', 0.1, 32, 0.1)}
      </details>
      {manual && (
        <details>
          <summary>{l('Shadow & reflection · 2D', '그림자 및 반사 · 2D')}</summary>
          {slider('foot', 'Contact position', '접지 위치')}
          {slider('contact', 'Contact shadow', '접촉 그림자')}
          {slider('spread', 'Width', '너비', 0.01, 2)}
          {slider('height', 'Height', '높이', 0.002, 1, 0.002)}
          {slider('cast', 'Cast shadow', '투영 그림자')}
          {color('shadowColor', l('Color', '색상'))}
          {slider('castAngle', 'Direction °', '방향 °', -180, 180, 1)}
          {slider('length', 'Length', '길이', 0, 3)}
          {slider('distance', 'Distance', '거리', -512, 512, 1)}
          {slider('falloff', 'Falloff', '감쇠', 0, 4)}
          {slider('blur', 'Softness', '부드러움', 0, 128, 0.1)}
          {slider('reflect', 'Reflection', '반사')}
          {slider('reach', 'Reflection length', '반사 길이', 0.01, 2)}
          {slider('fade', 'Fade', '페이드', 0, 4)}
          {slider('rough', 'Roughness', '거칠기', 0, 100, 0.1)}
          {slider('skew', 'Perspective skew', '원근 기울기', -2, 2)}
        </details>
      )}
      <details>
        <summary>{l('Depth & atmosphere', '깊이 및 대기 원근법')}</summary>
        {depth}
        <Toggle
          title={l('Near white · invert', '가까운 곳 흰색 · 반전')}
          value={v.invert}
          on={(invert) => set({ invert })}
        />
        {slider('depthAngle', 'Gradient direction °', '깊이 방향 °', -180, 180, 1)}
        {slider('near', 'Near', '근거리', 0, Math.max(0, v.far - 0.01))}
        {slider('far', 'Far', '원거리', Math.min(1, v.near + 0.01))}
        {slider('focus', 'Focus distance', '초점 거리')}
        {slider('depthBlur', 'Lens blur', '렌즈 흐림', 0, 64, 1)}
        {slider('foreground', 'Foreground blur', '전경 흐림')}
        {slider('haze', 'Atmospheric strength', '대기 강도', 0, 4)}
        {color('hazeColor', l('Haze', '안개 색상'))}
        {slider('reduction', 'Reduce saturation', '원거리 채도 감소')}
      </details>
    </>
  )
}

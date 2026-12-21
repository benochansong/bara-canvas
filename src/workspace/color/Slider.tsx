export function Slider({
  name,
  value,
  on,
  max = 100,
  min = 0,
  step = 1,
}: {
  name: string
  value: number
  on: (n: number) => void
  max?: number
  min?: number
  step?: number
}) {
  const set = (x: number) => on(Math.max(min, Math.min(max, Number(x.toFixed(4)))))
  return (
    <div
      className="cr-slider"
      onWheel={(e) => {
        if (document.activeElement === e.target)
          set(value + (e.deltaY < 0 ? step : -step) * (e.shiftKey ? 10 : 1))
      }}
      onKeyDown={(e) => {
        if (e.shiftKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          set(value + step * 10 * (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1))
        }
      }}
    >
      <span>{name}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={name}
        onChange={(e) => set(+e.target.value)}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={+value.toFixed(2)}
        aria-label={name}
        onChange={(e) => {
          if (e.target.value !== '') set(+e.target.value)
        }}
      />
    </div>
  )
}

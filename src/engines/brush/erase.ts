export function erase(opacity: number, mask: boolean, restore = false) {
  return (dst: Uint8ClampedArray, src: Uint8ClampedArray, i: number, weight: number) => {
    const j = mask ? i : i + 3,
      a = src[j]!,
      v = Math.min(1, Math.max(0, (weight * opacity) / 100))
    dst[j] = Math.round(a + ((mask && restore ? 255 : 0) - a) * v)
    return dst[j] !== a
  }
}

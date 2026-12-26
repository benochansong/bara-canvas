// Extended sRGB transfer. Preserve the sign until explicit output mapping.
export const decode = (x: number): number =>
  Math.abs(x) <= 0.04045 ? x / 12.92 : Math.sign(x) * ((Math.abs(x) + 0.055) / 1.055) ** 2.4
export const encode = (x: number): number =>
  Math.abs(x) <= 0.0031308 ? 12.92 * x : Math.sign(x) * (1.055 * Math.abs(x) ** (1 / 2.4) - 0.055)
export const lut = Float64Array.from({ length: 256 }, (_, i) => decode(i / 255))
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export const relative = (r: number, g: number, b: number) => luma(lut[r]!, lut[g]!, lut[b]!)
export const lightness = (r: number, g: number, b: number) =>
  (Math.max(r, g, b) + Math.min(r, g, b)) / 2
export const clamp = (n: number, hi = 1, lo = 0) => Math.min(hi, Math.max(lo, n))
export const hue = (n: number) => ((n % 360) + 360) % 360

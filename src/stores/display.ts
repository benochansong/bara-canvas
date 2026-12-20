import { create } from 'zustand'
import { defaults, type DisplaySettings } from '../engines/render/types'
import { cache, MiB } from '../engines/render/cache'
const key = 'bara.display.3'
export const choices = {
  quality: ['automatic', 'smooth', 'pixelated'],
  smoothing: ['balanced', 'high'],
  wheel: ['pointer', 'center'],
  grid: ['light', 'dark', 'solid'],
  checker: [4, 8, 16],
  tiles: ['autoTiles', 'alwaysTiles', 'off'],
  tileSize: [256, 512, 1024],
  limit: [16, 32, 64, 96, 128, 256],
} as const
export function sanitizeDisplay(value: Partial<DisplaySettings>) {
  const safe = { ...defaults }
  for (const name of Object.keys(safe) as (keyof DisplaySettings)[]) {
    const v = value[name]
    if (name in choices) {
      const allowed: readonly unknown[] = choices[name as keyof typeof choices]
      if (allowed.includes(v)) Object.assign(safe, { [name]: v })
    } else if (
      typeof safe[name] === 'boolean'
        ? typeof v === 'boolean'
        : typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v)
    )
      Object.assign(safe, { [name]: v })
  }
  return safe
}
function load() {
  try {
    return sanitizeDisplay(JSON.parse(localStorage.getItem(key) ?? '{}'))
  } catch {
    return { ...defaults }
  }
}
export const useDisplay = create<DisplaySettings>(load)
export function display(patch: Partial<DisplaySettings>) {
  const next = sanitizeDisplay({ ...useDisplay.getState(), ...patch })
  useDisplay.setState(next, true)
  cache.configure(next.limit * MiB)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* in memory only */
  }
}

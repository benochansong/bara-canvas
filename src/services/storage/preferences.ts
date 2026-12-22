import { create } from 'zustand'
export const intervals = [0, 30, 60, 180, 300, 600, 900]
interface Settings {
  seconds: number
  recovery: boolean
  limit: number
}
const key = 'bara.files'
function initial(): Settings {
  const defaults = { seconds: 60, recovery: true, limit: 20 }
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    return {
      seconds: intervals.includes(value.seconds) ? value.seconds : 60,
      recovery: value.recovery !== false,
      limit:
        Number.isInteger(value.limit) && value.limit >= 1 && value.limit <= 20 ? value.limit : 20,
    }
  } catch {
    return defaults
  }
}
export const useSettings = create<Settings>(initial)
export function configure(patch: Partial<Settings>) {
  useSettings.setState(patch)
  try {
    localStorage.setItem(key, JSON.stringify(useSettings.getState()))
  } catch {
    /* memory-only */
  }
}

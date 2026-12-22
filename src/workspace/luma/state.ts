import { create } from 'zustand'
import type { Settings } from '../../engines/luma/model'
export type Start = { session?: string; mode?: 'luStudio' | 'luExposure'; preset?: Settings }
export const ui = create<Start>(() => ({}))
export function close() {
  ui.setState({ session: undefined, mode: undefined, preset: undefined })
}

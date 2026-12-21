import { create } from 'zustand'
import type { Tab } from './workspace'
import type { Mask } from '../engines/selection/mask'
import type { Tool, Frame, Display, Analysis, Output, Brush } from '../engines/refine/model'
import type { View } from '../engines/render/coordinates'
import type { TextKey } from '../i18n'
export type Session = {
  id: string
  tab: Tab
  createdAt: number
  original?: Mask
  existing?: Mask
  initial: Frame
  frame: Frame
  preview?: Analysis
  draft?: { mask: Mask; scale: number }
  undo: Frame[]
  redo: Frame[]
  tool: Tool
  view: View
  display: Display
  brush: Brush
  output: Output
  revision: number
  progress?: number
  busy?: 'stroke' | 'preview' | 'output'
  error?: TextKey
  gesture?: string
  cancelId: number
}
export const useRefine = create<{ session?: Session }>(() => ({}))
export const get = () => useRefine.getState().session
export function update(p: Partial<Session>) {
  const session = get()
  if (session) useRefine.setState({ session: { ...session, ...p } })
}

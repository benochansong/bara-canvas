import { create } from 'zustand'
import { en, ko } from './messages'
export type TextKey = keyof typeof en
export type Language = 'en' | 'ko'
const key = 'bara.language'
function initial(): Language {
  try {
    return localStorage.getItem(key) === 'ko' ? 'ko' : 'en'
  } catch {
    return 'en'
  }
}
export const useLocale = create<{ language: Language }>(() => ({ language: initial() }))
export function setLanguage(language: Language) {
  useLocale.setState({ language })
  try {
    localStorage.setItem(key, language)
  } catch {
    /* Preference stays in memory when storage is restricted. */
  }
}
export function useText() {
  return useLocale((s) => (s.language === 'ko' ? ko : en))
}
export const messages = () => (useLocale.getState().language === 'ko' ? ko : en)

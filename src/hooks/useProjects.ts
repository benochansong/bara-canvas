import { useEffect, useRef } from 'react'
import { autosave, watchChanges, allowRecoveryPrompt } from '../services/autosave'
import { useSettings } from '../services/storage/preferences'
import { refreshLibrary } from '../services/storage/library'
import { pendingRecovery, notice, openSources } from '../services/lifecycle'
import { messages } from '../i18n'
import { cancelled, pickFiles } from '../services/files'

export function useProjects(onRecovery: () => void) {
  const seconds = useSettings((s) => s.seconds)
  const startup = useRef(onRecovery)
  const input = useRef<HTMLInputElement>(null)
  const insert = useRef<HTMLInputElement>(null)
  const expected = useRef<string | undefined>(undefined)
  useEffect(() => {
    let active = true
    const unsubscribe = watchChanges()
    void refreshLibrary().then(() => {
      if (
        active &&
        allowRecoveryPrompt() &&
        useSettings.getState().recovery &&
        pendingRecovery().length
      )
        startup.current()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  useEffect(() => {
    if (!seconds) return
    const timer = setInterval(() => void autosave(), seconds * 1000)
    return () => clearInterval(timer)
  }, [seconds])
  function choose(files: File[]) {
    if (expected.current && files[0]?.name !== expected.current)
      notice(messages().libraryHint + ' ' + expected.current)
    else void openSources(files)
    expected.current = undefined
  }
  async function browse(fileName?: string) {
    expected.current = fileName
    if (fileName) notice(messages().libraryHint + ' ' + fileName)
    try {
      const pending = pickFiles()
      if (!pending) {
        input.current?.click()
        return
      }
      const files = await pending
      if (fileName && files[0]?.name !== fileName) notice(messages().libraryHint + ' ' + fileName)
      else await openSources(files)
      expected.current = undefined
    } catch (error) {
      if (!cancelled(error)) input.current?.click()
    }
  }
  return { input, insert, choose, browse }
}

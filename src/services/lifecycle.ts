import { Transaction } from '../core/commands/transaction'
import { layerEdit } from '../core/commands/layers'
import { plan } from '../core/layer/operations'
import { startWork, endWork } from './history'
import { create } from 'zustand'
import { markSaved } from '../core/history/timeline'
import { estimatedMiB, type RasterDocument } from '../core/document/model'
import { loadImage, sideLimit } from '../engines/file/images'
import { deserialize, serialize, type Stage } from '../engines/file/project/io'
import { MAX_DECODED, MAX_LAYERS, check } from '../engines/file/project/limits'
import { messages, type TextKey } from '../i18n'
import { useWorkspace, type Tab } from '../stores/workspace'
import { current } from '../stores/workspace'
import { resources, imageIds } from './resources'
import { cancelled, chooseTarget, downloadProject, nativeSave, writeFile } from './files'
import { remember, useLibrary } from './storage/library'
import type { Recovery } from './storage/database'

export type PromptKind = 'close' | 'saveAs' | 'downloadCheck' | 'continueSave'
interface Prompt {
  kind: PromptKind
  name: string
  finish: (answer: string | null) => void
}
interface Operation {
  busy: boolean
  prompt?: Prompt
  progress?: { stage: Stage; name: string; abort?: () => void }
  notices: string[]
}
export const useOperation = create<Operation>(() => ({ busy: false, notices: [] }))
export function notice(text: string) {
  useOperation.setState((s) => ({ notices: [...s.notices, text] }))
}
export function errorMessage(error: unknown, fallback: TextKey) {
  const t = messages()
  const code = error instanceof Error ? error.message : ''
  const known: TextKey[] = [
    'unsupported',
    'decodeError',
    'invalidProject',
    'unsupportedFeature',
    'unsupportedVersion',
    'integrityError',
    'tooLarge',
    'canvasError',
    'invalidName',
    'workerError',
    'layerError',
    'historyError',
    'protectedLayer',
    'sameParent',
    'mergeUnsafe',
  ]
  if (code === 'invalidSize') return t.invalidSize + ' ' + sideLimit()
  return t[known.find((k) => k === code) ?? fallback]
}
function ask(kind: PromptKind, name: string) {
  return new Promise<string | null>((resolve) => {
    useOperation.setState({
      prompt: {
        kind,
        name,
        finish: (answer) => {
          useOperation.setState({ prompt: undefined })
          resolve(answer)
        },
      },
    })
  })
}
function progressFor(name: string, controller: AbortController) {
  return (stage: Stage) =>
    useOperation.setState({
      progress: { stage, name, abort: stage === 'writing' ? undefined : () => controller.abort() },
    })
}
async function sequence(fn: () => Promise<void>) {
  if (useOperation.getState().busy) {
    notice(messages().busy)
    return
  }
  useOperation.setState({ busy: true })
  try {
    await fn()
  } catch (error) {
    if (!cancelled(error)) notice(errorMessage(error, 'openError'))
  } finally {
    useOperation.setState({ busy: false, progress: undefined, prompt: undefined })
  }
}
export function status(tab: Tab): TextKey {
  if (tab.saving) return 'saving'
  if (tab.failed) return 'saveFailed'
  if (tab.recovered) return 'recovered'
  if (tab.doc.dirty)
    return !tab.doc.lastSavedAt && tab.savedId === null && !tab.past.length ? 'fresh' : 'changed'
  return tab.doc.lastSavedAt ? 'saved' : 'original'
}
const find = (session: string) => useWorkspace.getState().tabs.find((t) => t.session === session)
type Outcome = 'saved' | 'cancelled' | 'saveFailed'
async function saveOne(tab: Tab, as = false): Promise<Outcome> {
  const { session } = tab
  const patch = (change: (t: Tab) => Tab) => useWorkspace.getState().patch(session, change)
  const controller = new AbortController()
  const progress = progressFor(tab.doc.name, controller)
  const release = resources.pin(tab.doc)
  try {
    if (!as && tab.handle && !confirm(messages().confirmOverwrite + '\n' + tab.handle.name))
      return 'cancelled'
    const target = await chooseTarget(tab, as, (name) => ask('saveAs', name))
    if (!target || !find(session)) return 'cancelled'
    patch((t) => ({ ...t, barrier: true, saving: true, failed: false }))
    const time = Date.now()
    const doc = { ...tab.doc, savedRevision: tab.doc.revision, lastSavedAt: time }
    const { file, preview } = await serialize(doc, tab.view, controller.signal, progress)
    controller.signal.throwIfAborted()
    if (!find(session)) return 'cancelled'
    progress('writing')
    if (target.handle) await writeFile(target.handle, file)
    else {
      downloadProject(file, target.name)
      if (!(await ask('downloadCheck', target.name))) return 'cancelled'
    }
    patch((t) => ({
      ...markSaved(t, tab, time),
      recovered: false,
      fileName: target.name,
      fileSize: file.size,
      handle: target.handle,
    }))
    await remember(doc, preview, file.size, target.name, target.handle)
    return 'saved'
  } catch (error) {
    if (cancelled(error)) return 'cancelled'
    patch((t) => ({ ...t, failed: true }))
    notice(tab.doc.name + ' — ' + errorMessage(error, 'saveError'))
    return 'saveFailed'
  } finally {
    release()
    patch((t) => ({ ...t, saving: false }))
    useOperation.setState({ progress: undefined })
  }
}
export function saveCurrent(as = false) {
  return sequence(async () => {
    const tab = current(useWorkspace.getState())
    if (tab) await saveOne(tab, as)
  })
}
export function saveAll() {
  return sequence(async () => {
    const list = useWorkspace.getState().tabs.filter((t) => t.doc.dirty)
    const t = messages()
    const summary: string[] = []
    let stop = false
    for (const [i, item] of list.entries()) {
      const tab = find(item.session)
      if (!tab?.doc.dirty || stop) {
        summary.push(item.doc.name + ' — ' + t.skipped)
        continue
      }
      if (i && nativeSave() && !tab.handle && !(await ask('continueSave', tab.doc.name))) {
        summary.push(tab.doc.name + ' — ' + t.cancelled)
        stop = true
        continue
      }
      const result = await saveOne(tab)
      summary.push(tab.doc.name + ' — ' + t[result])
      if (result === 'cancelled') stop = true
    }
    if (summary.length) notice(summary.join('\n'))
  })
}
export function closeDocuments(ids: string[]) {
  return sequence(async () => {
    for (const id of ids) {
      const tab = useWorkspace.getState().tabs.find((t) => t.doc.id === id)
      if (!tab) continue
      if (tab.doc.dirty) {
        const choice = await ask('close', tab.doc.name)
        if (!choice) break
        if (choice === 'save' && ((await saveOne(tab)) !== 'saved' || find(tab.session)?.doc.dirty))
          break
      }
      if (find(tab.session)) useWorkspace.getState().close(id)
    }
  })
}
export type Source = File | FileSystemFileHandle | Recovery
function insertLayer(opened: RasterDocument, tx: Transaction) {
  const layer = opened.layers[1]!
  const active = tx.current
  if (
    active.doc.layers.length >= MAX_LAYERS ||
    imageIds(active.doc).size >= 64 ||
    resources.bytes(active.doc) + resources.bytes(opened) > MAX_DECODED
  ) {
    if (layer.resourceId) resources.release(layer.resourceId)
    throw new Error('tooLarge')
  }
  try {
    const command = plan(active.doc, active.selected, {
      kind: 'insert',
      layer: {
        ...layer,
        x: Math.floor((active.doc.width - layer.width) / 2),
        y: Math.floor((active.doc.height - layer.height) / 2),
      },
    })
    check(command, 'historyError')
    tx.executeCommand(layerEdit(active, command))
  } catch (e) {
    if (layer.resourceId) resources.release(layer.resourceId)
    throw e
  }
}
export function openSources(sources: Source[], insert = false) {
  return sequence(async () => {
    const tab = insert ? current(useWorkspace.getState()) : undefined
    const tx = new Transaction(),
      staged: string[] = []
    let done = false
    if (insert && !tab) return
    if (tab) {
      startWork(tab, tx.id)
      tx.beginTransaction(tab)
    }
    try {
      for (const source of sources) {
        const backup = 'stateId' in source ? source : undefined
        const handle = 'getFile' in source ? source : undefined
        let failure: TextKey = 'openError'
        try {
          const file = source instanceof File ? source : (backup?.file ?? (await handle!.getFile()))
          const controller = new AbortController()
          if (backup || /\.bcanvas$/i.test(source.name)) {
            failure = 'invalidProject'
            check(!insert)
            const { doc, view, preview } = await deserialize(
              file,
              controller.signal,
              progressFor(source.name, controller),
            )
            const options = backup
              ? { view, recovered: true, session: backup.id }
              : { view, fileName: source.name, fileSize: file.size, handle }
            useWorkspace.getState().add({ ...doc, dirty: !!backup }, options)
            if (!backup) await remember(doc, preview, file.size, source.name, handle)
          } else {
            failure = 'decodeError'
            progressFor(source.name, controller)('decoding')
            const doc = await loadImage(
              file as File,
              (size) =>
                estimatedMiB(size) < 128 ||
                confirm(messages().memory + ' ' + estimatedMiB(size) + ' MiB'),
              controller.signal,
            )
            if (doc) {
              if (insert) {
                insertLayer(doc, tx)
                staged.push(...imageIds(doc))
              } else useWorkspace.getState().add(doc)
            }
          }
        } catch (error) {
          if (cancelled(error)) return
          notice(source.name + ' — ' + errorMessage(error, failure))
        } finally {
          useOperation.setState({ progress: undefined })
        }
      }
      if (tab) {
        const command = tx.commitTransaction()
        if (command) {
          const state = useWorkspace.getState()
          check(
            current(state)?.historyId === tab.historyId &&
              state.record(
                tab.session,
                command.children.length === 1 ? command.children[0]! : command,
                tx.id,
              ),
            'historyError',
          )
        }
      }
      done = true
    } catch (error) {
      notice(errorMessage(error, 'historyError'))
    } finally {
      if (!done) {
        if (tx.getTransactionState() === 'Active') tx.cancelTransaction()
        for (const id of staged) resources.release(id)
      }
      if (tab) endWork(tab, tx.id, done)
    }
  })
}
export function pendingRecovery() {
  const tabs = useWorkspace.getState().tabs
  return useLibrary.getState().recovery.filter((entry) => !tabs.some((t) => t.session === entry.id))
}

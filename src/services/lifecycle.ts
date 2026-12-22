import { saveRecoveryCopies } from './autosave'
import { useSettings } from './storage/preferences'
import { saveContents, pathOf } from './smart'
import { recordFault } from './faults'
import { Transaction } from '../core/commands/transaction'
import { Command, layerEdit } from '../core/commands/layers'
import { plan } from '../core/layer/operations'
import { startWork, endWork } from './history'
import { create } from 'zustand'
import { markSaved } from '../core/history/timeline'
import { type RasterDocument } from '../core/document/model'
import { importImage, place, releaseDoc, type Placement } from '../engines/file/importer'
import { sideLimit } from '../engines/file/registry'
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
  receipt?: string
}
export const useOperation = create<Operation>(() => ({ busy: false, notices: [] }))
let receiptTimer: ReturnType<typeof setTimeout>
export function receipt(receipt: string) {
  clearTimeout(receiptTimer)
  useOperation.setState({ receipt })
  receiptTimer = setTimeout(() => useOperation.setState({ receipt: undefined }), 3200)
}
export function notice(text: string) {
  useOperation.setState((s) => ({ notices: [...s.notices, text] }))
}
const reported = new WeakSet<Error>()
export function errorMessage(error: unknown, fallback: TextKey) {
  const t = messages()
  const code = error instanceof Error ? error.message : ''
  const known: TextKey[] = [
    'cpMissing',
    'cpConvergence',
    'alGroupNeeded',
    'alNeedMore',
    'alSelectKey',
    'alNeedGuide',
    'invalidMeasure',
    'layoutInvalid',
    'clipUnsupported',
    'pasteNoSelection',
    'pasteNoImage',
    'arrInvalid',
    'badTransform',
    'lockedTransform',
    'smartStale',
    'smartBoundary',
    'smartDepth',
    'smartCycle',
    'smartUnavailable',
    'badLink',
    'badClip',
    'partialClip',
    'passLimit',
    'invalidDependency',
    'unsafeSvg',
    'noPixels',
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
  const key = code === 'invalidSize' ? 'invalidSize' : (known.find((k) => k === code) ?? fallback)
  if (error instanceof Error && !reported.has(error)) {
    reported.add(error)
    recordFault(key, fallback, error)
  }
  return key === 'invalidSize' ? t.invalidSize + ' ' + sideLimit() : t[key]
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
  if (tab.owner && !tab.doc.dirty) return 'smartApplied'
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
    if (!as && tab.owner) {
      patch((t) => ({ ...t, saving: true, barrier: true }))
      progress('packing')
      await saveContents(tab, controller.signal)
      if (useSettings.getState().seconds && !(await saveRecoveryCopies()))
        notice(messages().qaRetained)
      receipt(messages().smartChanged)
      return 'saved'
    }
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
      owner: as ? undefined : t.owner,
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
    const list = useWorkspace
      .getState()
      .tabs.slice()
      .sort((a, b) => pathOf(b).length - pathOf(a).length)
    const t = messages()
    const summary: string[] = []
    let stop = false
    for (const [i, item] of list.entries()) {
      const tab = find(item.session)
      if (!tab?.doc.dirty || stop) {
        summary.push(item.doc.name + ' — ' + t.skipped)
        continue
      }
      if (
        i &&
        !tab.owner &&
        nativeSave() &&
        !tab.handle &&
        !(await ask('continueSave', tab.doc.name))
      ) {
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
    const all = useWorkspace.getState().tabs
    const closing = new Set(all.filter((t) => ids.includes(t.doc.id)).map((t) => t.session))
    for (const t of all) if (t.owner && closing.has(t.owner.parent)) closing.add(t.session)
    for (const {
      doc: { id },
    } of all
      .filter((t) => closing.has(t.session))
      .sort((a, b) => pathOf(b).length - pathOf(a).length)) {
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
function insertLayer(opened: RasterDocument, tx: Transaction, placement: Placement) {
  const active = tx.current
  const layers = place(opened, active.doc, placement)
  check(
    layers.length &&
      layers.length + active.doc.layers.length <= MAX_LAYERS &&
      imageIds(active.doc).size + imageIds(opened).size <= 64 &&
      resources.bytes(active.doc) + resources.bytes(opened) <= MAX_DECODED,
    'tooLarge',
  )
  const command = plan(active.doc, active.selected, { kind: 'insert', layer: layers.at(-1)! })
  check(command, 'historyError')
  if (layers.length === 1) tx.executeCommand(layerEdit(active, command))
  else {
    const top = command.after.layers.find((l) => l.id === layers.at(-1)!.id)!
    const next = command.after.layers.flatMap((l) =>
      l === top ? layers.map((row) => ({ ...row, parentId: row.parentId ?? top.parentId })) : [l],
    )
    const doc = { ...active.doc, layers: next, activeLayerId: top.id }
    const edit = new Command('insert', active, { doc, selected: [top.id] })
    edit.validate(active)
    tx.executeCommand(edit)
  }
}
export function openSources(sources: Source[], insert = false, settings = false, asLayers = false) {
  return sequence(async () => {
    const tab = insert ? current(useWorkspace.getState()) : undefined
    const tx = new Transaction(),
      staged: string[] = []
    let done = false
    if (insert && !tab) return
    let first: RasterDocument | undefined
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
          const zip = new Uint8Array(await file.slice(0, 4).arrayBuffer())
          const native = /\.bcanvas$/i.test(source.name)
          if (backup || native || (zip[0] === 80 && zip[1] === 75)) {
            failure = 'invalidProject'
            check(!insert && !asLayers)
            if (backup) check(!find(backup.id), 'invalidProject')
            const { doc, view, preview, repairs } = await deserialize(
              file,
              controller.signal,
              progressFor(source.name, controller),
            )
            const options = backup
              ? { view, recovered: true, session: backup.id }
              : repairs
                ? { view, recovered: true }
                : {
                    view,
                    fileName: native ? source.name : undefined,
                    fileSize: file.size,
                    handle: native ? handle : undefined,
                  }
            useWorkspace.getState().add({ ...doc, dirty: !!backup || !!repairs }, options)
            if (backup?.owner) {
              const owner = backup.owner
              const state = useWorkspace.getState()
              const asset = state.tabs
                .find((t) => t.session === owner.parent)
                ?.doc.layers.find((l) => l.smart?.asset.id === owner.asset)?.smart?.asset
              const parent = state.tabs.find((t) => t.session === owner.parent)
              if (
                parent &&
                parent.session !== backup.id &&
                asset?.revision === owner.revision &&
                JSON.stringify(owner.path) === JSON.stringify([...pathOf(parent), owner.asset])
              )
                state.patch(backup.id, (t) => ({
                  ...t,
                  owner: { ...owner, source: asset.content },
                }))
            }
            if (doc.layers.some((l) => l.filterStack?.unavailable?.length))
              notice(messages().sfUnavailable)
            if (repairs) notice(messages().cxRecovery + ' (' + repairs + ')')
            else if (!backup && native) await remember(doc, preview, file.size, source.name, handle)
            if (!native && !backup && !repairs)
              notice(source.name + ' — ' + messages().detectedFormat + ' .bcanvas')
          } else {
            failure = 'decodeError'
            progressFor(source.name, controller)('decoding')
            const result = await importImage(
              file as File,
              controller.signal,
              insert || asLayers,
              settings,
            )
            for (const doc of result.docs) {
              if (asLayers && !first) {
                first = { ...doc, dirty: true }
                tx.beginTransaction({ doc: first, selected: [first.activeLayerId] })
                staged.push(...imageIds(doc))
              } else if (insert || asLayers) {
                try {
                  insertLayer(doc, tx, result.placement)
                  staged.push(...imageIds(doc))
                } catch (e) {
                  releaseDoc(doc)
                  throw e
                }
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
      if (first) {
        const { doc } = tx.current
        tx.commitTransaction()
        useWorkspace.getState().add(doc)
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

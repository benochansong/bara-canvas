import { useState } from 'react'
import { Dialog } from '../../../components/Dialog'
import { useText, type TextKey } from '../../../i18n'
import { type Tab, useWorkspace } from '../../../stores/workspace'
import { LayerTree } from '../../../core/layer/tree'
import { type Asset, type SmartLayer, smartLayer, uniqueAssets } from '../../../engines/smart/model'
import { attach, inspectLink, setLink } from '../../../engines/smart/links'
import {
  openSource,
  prepare,
  snapshot,
  resetFrame,
  type Reset,
} from '../../../engines/smart/resources'
import { releaseDoc } from '../../../engines/file/importer'
import { defaultName, check } from '../../../engines/file/project/limits'
import { resources } from '../../../services/resources'
import { rasterize } from '../../../services/rasterize'
import {
  convert,
  selection,
  change,
  metadata,
  independentCopy,
  openContents,
  pathOf,
  publish,
  replacement,
  live,
} from '../../../services/smart'
import {
  type Source,
  selectSource,
  formats,
  exportAsset,
  packageKeys,
  packageProject,
  fromClipboard,
  linkExport,
  type PackageKey,
} from '../../../services/smartFiles'
import { cancelled, downloadProject, nativeSave } from '../../../services/files'
import { errorMessage, notice, receipt } from '../../../services/lifecycle'
import type { MenuItem } from '../../menus/MenuBar'
import { Assets, Details } from './Details'
import { Place, Replace, Filters, type Draft } from './Editors'
import './smart.css'
type Sheet = {
  key: TextKey
  tab: Tab
  l?: SmartLayer
  inside?: Tab['doc']
  asset?: Asset
  rid?: string
  source?: Source
  focus?: string
}
const resetKeys: Reset[] = [
  'smartReset',
  'smartRotation',
  'smartPerspective',
  'smartScale',
  'smartSize',
]
function Package({ tab, send }: { tab: Tab; send: (opts: PackageKey[]) => void }) {
  const t = useText(),
    [opts, choose] = useState<PackageKey[]>(['smartReport', 'smartPreviewFile', 'smartInclude'])
  return (
    <>
      <p>
        {tab.doc.name} · {uniqueAssets(tab.doc.layers).length} {t.smartAssets}
      </p>
      {packageKeys.map((k) => (
        <label className="so-check" key={k}>
          <input
            type="checkbox"
            checked={opts.includes(k)}
            onChange={(e) => choose(e.target.checked ? [...opts, k] : opts.filter((x) => x !== k))}
          />
          {t[k]}
        </label>
      ))}
      <p>{t.smartUseCache}</p>
      <footer>
        <button className="primary" onClick={() => send(opts)}>
          {t.smartPackage}
        </button>
      </footer>
    </>
  )
}
export function useSmart(tab: Tab | undefined, blocked: boolean) {
  const t = useText(),
    [sheet, show] = useState<Sheet>(),
    [working, set] = useState<AbortController>()
  const tree = tab && new LayerTree(tab.doc.layers),
    active = tree && tree.get(tab!.doc.activeLayerId)
  const one = tab?.selected.length === 1 && smartLayer(active) ? active : undefined
  const disabled = !tab || !!tab.pending || blocked || !!working
  const linked = tab && uniqueAssets(tab.doc.layers).some((a) => a.kind === 'linked')
  function close(keep = false) {
    if (sheet?.inside) releaseDoc(sheet.inside)
    if (sheet?.rid && !keep) resources.release(sheet.rid)
    show(undefined)
  }
  async function job(run: (signal: AbortSignal) => Promise<void>) {
    const ctrl = new AbortController()
    set(ctrl)
    try {
      await run(ctrl.signal)
    } catch (e) {
      if (!cancelled(e)) notice(errorMessage(e, 'smartError'))
    } finally {
      set(undefined)
    }
  }
  function run(key: TextKey, l = one, focus?: string) {
    if (!tab || disabled) return
    if (sheet) close()
    const a = l?.smart.asset
    const open = (extra?: Partial<Sheet>) => show({ tab, key, l, focus, ...extra })
    void job(async (signal) => {
      if (key === 'smartConvert') return convert(tab, signal)
      if (key === 'smartFromTab' && !focus) {
        open()
        return
      }
      if (
        key === 'placeEmbedded' ||
        key === 'placeLinked' ||
        key === 'smartFromTab' ||
        key === 'smartClipboard' ||
        key === 'smartReplace' ||
        key === 'smartRelink' ||
        key === 'smartUpdate'
      ) {
        const placing = !['smartReplace', 'smartRelink', 'smartUpdate'].includes(key)
        const link = key === 'placeLinked' || key === 'smartUpdate' || key === 'smartRelink'
        const from =
          key === 'smartFromTab'
            ? useWorkspace.getState().tabs.find((t) => t.session === focus)
            : undefined
        const source = from
          ? undefined
          : key === 'smartClipboard'
            ? { file: await fromClipboard() }
            : key === 'smartUpdate' && a
              ? ((await inspectLink(a, true)) ?? (await selectSource(true)))
              : await selectSource(link)
        if (!source && !from) return
        signal.throwIfAborted()
        const ids: string[] = []
        let inside: Tab['doc'] | undefined,
          keep = false
        try {
          inside = from ? selection(from).doc : await openSource(source!.file, signal)
          const asset = await prepare(inside, signal, pathOf(tab), {
            file: source?.file,
            linked: link,
            previous: placing ? undefined : a,
          })
          live(tab)
          if (placing) {
            const bitmap = await snapshot(inside)
            if (signal.aborted) {
              bitmap.close()
              return
            }
            open({ asset, rid: resources.add(bitmap), source })
          } else if (key === 'smartReplace') {
            keep = true
            open({ inside, asset })
          } else {
            const doc = await replacement(tab, l!, asset, inside, ids)
            signal.throwIfAborted()
            publish(tab, key === 'smartUpdate' ? key : 'smartRelink', doc)
            ids.length = 0
            await attach(asset, source?.handle)
          }
        } catch (e) {
          if (a && link && !cancelled(e))
            setLink(a, e instanceof Error && e.message === 'unsupported' ? 'UNSUPPORTED' : 'ERROR')
          throw e
        } finally {
          if (inside && !from && !keep) releaseDoc(inside)
          for (const id of ids) resources.release(id)
        }
        return
      }
      if (!l || !a) {
        open()
        return
      }
      if (key === 'smartEdit') {
        if (a.kind !== 'linked' || confirm(a.filename + '\n' + t.smartEditCopy))
          await openContents(tab, a, signal)
      } else if (key === 'smartCopy') independentCopy(tab)
      else if (key === 'smartRename') {
        const name = prompt(t.smartRename, a.name)?.trim()
        if (name && name !== a.name) metadata(tab, a, { ...a, name: name.slice(0, 255) }, key)
      } else if (key === 'smartEmbed')
        metadata(
          tab,
          a,
          { ...a, kind: 'embedded', revision: a.revision + 1, updated: Date.now() },
          key,
        )
      else if (key === 'smartLink') {
        await linkExport(tab, a)
        if (!nativeSave()) notice(t.smartPickerHint)
      } else if (resetKeys.includes(key as Reset)) {
        check(tree?.allowed(l, 'transform') && tree.allowed(l, 'position'), 'protectedLayer')
        change(tab, l, resetFrame(l, key as Reset), key as Reset)
      } else open()
    })
  }
  const file: MenuItem[] = (
    ['placeEmbedded', 'placeLinked', 'smartClipboard', 'smartFromTab', 'smartPackage'] as const
  ).map((key) => ({
    key,
    disabled:
      disabled ||
      (key === 'smartFromTab' && useWorkspace.getState().tabs.length < 2) ||
      (key === 'smartClipboard' && !navigator.clipboard?.read),
    run: () => run(key),
  }))
  const layer: MenuItem[] = (
    [
      'smartConvert',
      'smartEdit',
      'smartReplace',
      'smartCopy',
      'smartExport',
      'smartFilters',
      'smartRelink',
      'smartUpdate',
      'smartAll',
      'smartMissing',
      'smartEmbed',
      'smartLink',
      ...resetKeys,
      'smartRaster',
      'smartProperties',
    ] as const
  ).map((key) => {
    const avail =
      key === 'smartConvert'
        ? tab?.selected.length && !one
        : key === 'smartAll' || key === 'smartMissing'
          ? linked
          : one &&
            (['smartProperties', 'smartExport'].includes(key) ||
              (tree!.allowed(one, key === 'smartFilters' ? 'effects' : 'edit') &&
                (!['smartUpdate', 'smartEmbed', 'smartLink'].includes(key) ||
                  one.smart.asset.kind === (key === 'smartLink' ? 'embedded' : 'linked'))))
    return {
      key,
      section: 'smartObjects',
      disabled: disabled || !avail,
      hint: !avail
        ? 'smartUnavailable'
        : key === 'smartCopy'
          ? 'smartIndependent'
          : key === 'smartReset'
            ? 'smartFrame'
            : undefined,
      run: (focus) => run(key, one, focus),
    }
  })
  const item: MenuItem = { key: 'smartAssets', run: () => run('smartAssets'), disabled }
  function content(s: Sheet) {
    const { tab, key, l, inside, asset, rid, source, focus } = s,
      a = l?.smart.asset
    const done = (d: Draft) => {
      try {
        publish(
          tab,
          key === 'smartReplace' ? key : key === 'placeLinked' ? key : 'placeEmbedded',
          d.doc,
          d.selected,
        )
        if (asset?.kind === 'linked') void attach(asset, source?.handle)
        close(true)
        return true
      } catch (err) {
        notice(errorMessage(err, 'smartError'))
        close()
        return false
      }
    }
    if (asset && rid) return <Place tab={tab} asset={asset} rid={rid} done={done} />
    if (inside && asset && l)
      return <Replace tab={tab} asset={asset} inside={inside} l={l} done={done} />
    if (key === 'smartFromTab')
      return (
        <div className="so-tools">
          {useWorkspace
            .getState()
            .tabs.filter((t) => t.session !== tab.session)
            .map((other) => (
              <button key={other.session} onClick={() => run(key, undefined, other.session)}>
                {other.doc.name} · {other.selected.length}
              </button>
            ))}
        </div>
      )
    if (key === 'smartPackage')
      return (
        <Package
          tab={tab}
          send={(opts) => {
            close()
            void job(async (signal) => {
              const { blob, warnings } = await packageProject(tab, opts, signal)
              downloadProject(blob, defaultName(tab.doc.name) + '.zip')
              if (warnings.length)
                notice(
                  t.smartUseCache +
                    '\n' +
                    warnings.map((w) => w.filename + ' · ' + w.status).join('\n'),
                )
              else receipt(t.smartPackage + ' · ' + Math.ceil(blob.size / 1024) + ' KiB')
            })
          }}
        />
      )
    if (l && a) {
      if (key === 'smartFilters') return <Filters l={l} tab={tab} focus={focus} close={close} />
      if (key === 'smartProperties')
        return (
          <>
            <Details tab={tab} l={l} menu={layer} />
            <p>{t.smartIndependent}</p>
          </>
        )
      if (key === 'smartExport')
        return (
          <>
            <Details tab={tab} l={l} />
            {a.edited && a.source && <p>{t.smartEdited}</p>}
            <div className="so-tools">
              {formats.map((k) => (
                <button
                  disabled={k === 'smartOriginal' && !a.source}
                  key={k}
                  onClick={() => {
                    close()
                    void job((signal) => exportAsset(a, k, signal))
                  }}
                >
                  {k === 'smartOriginal' ? t.smartOriginal : k.toUpperCase()}
                </button>
              ))}
            </div>
          </>
        )
      if (key === 'smartRaster')
        return (
          <>
            <p>{t.smartLoss}</p>
            <div className="so-tools">
              {(['smartContent', 'smartBake'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    close()
                    void job(() =>
                      rasterize(
                        tab,
                        k === 'smartContent' ? 'rasterizeTransform' : 'rasterizeLayer',
                        true,
                      ),
                    )
                  }}
                >
                  {t[k]}
                </button>
              ))}
            </div>
          </>
        )
    }
    return <Assets tab={tab} mode={key} run={run} close={close} />
  }
  const wide = sheet && ['smartAll', 'smartAssets', 'smartMissing'].includes(sheet.key)
  const side = sheet && (!!sheet.asset || sheet.key === 'smartFilters')
  const dialog = sheet ? (
    <Dialog
      title={sheet.key === 'smartAssets' ? t.smartManager : t[sheet.key]}
      className={'so-dialog ' + (wide ? 'so-wide' : side ? 'so-side' : '')}
      dismiss={() => close()}
    >
      {content(sheet)}
      <footer>
        <button onClick={() => close()}>{t.cancel}</button>
      </footer>
    </Dialog>
  ) : working ? (
    <Dialog title={t.smartPreparing} dismiss={() => working.abort()}>
      <progress />
    </Dialog>
  ) : undefined
  return { dialog, file, layer, item }
}

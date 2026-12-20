import { it, expect, describe, beforeAll, afterEach } from 'vitest'
import { zipSync } from 'fflate'
import { createDocument } from '../core/document/model'
import { markSaved } from '../core/history/timeline'
import { current, useWorkspace } from '../stores/workspace'
import { resources } from '../services/resources'
import { encode, decode } from '../engines/file/project/codec'
import { checksums, validate, json } from '../engines/file/project/validation'
import { assetPath, validName, type Entries } from '../engines/file/project/limits'
import { pack, unpack, directory } from '../engines/file/project/compression'
import { centered } from '../engines/render/coordinates'

const spec = {
  name: 'Round trip',
  width: 1,
  height: 1,
  background: 'transparent',
  color: '',
} as const
const id = crypto.randomUUID()
const doc = createDocument(spec, id)
const view = { ...centered(2), pan: { x: 8, y: -3 } }
const png = new Blob(
  [
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/VscvDQAAAABJRU5ErkJggg==',
      'base64',
    ),
  ],
  { type: 'image/png' },
)
let file: Blob
let entries: Entries
beforeAll(async () => {
  doc.layers[1]!.name = 'Sky'
  doc.layers[0]!.visible = false
  file = await encode({ doc, view, appVersion: '0.2.0-alpha', assets: { [id]: png }, preview: png })
  entries = await unpack(await file.arrayBuffer())
})
describe('native container', () => {
  it('preserves document metadata, layer order, active selection, visibility, zoom, pan and bytes', async () => {
    const restored = await decode(file, 8192)
    expect(restored.doc).toEqual(doc)
    expect(restored.view).toEqual(view)
    expect(await restored.assets[id]!.arrayBuffer()).toEqual(await png.arrayBuffer())
    expect(restored.dimensions).toEqual({ width: 1, height: 1 })
  })
  it('reads flat 002/003 layers with absent tree metadata', async () => {
    const files = structuredClone(entries)
    const parse = (key: string) => JSON.parse(new TextDecoder().decode(files[key]))
    const manifest = parse('manifest.json')
    manifest.requiredFeatures = manifest.requiredFeatures.filter((k: string) => k !== 'layerTree')
    files['manifest.json'] = json(manifest)
    const old = parse('layers.json')
    for (const layer of old)
      for (const k of [
        'parentId',
        'label',
        'positionLock',
        'alphaLock',
        'pixelLock',
        'modifiedAt',
        'createdAt',
        'contentRevision',
        'thumbnailRevision',
      ])
        delete layer[k]
    files['layers.json'] = json(old)
    files['checksums.json'] = json(await checksums(files))
    const result = await decode(new Blob([new Uint8Array(pack(files))]), 8192)
    expect(result.doc.layers[1]).toMatchObject({ label: 'none', parentId: null, resourceId: id })
  })
  it('rejects altered raster content even with rebuilt ZIP CRCs', async () => {
    const files = structuredClone(entries)
    files[assetPath(id)]![32] = 1
    await expect(decode(new Blob([new Uint8Array(pack(files))]), 8192)).rejects.toThrow(
      'integrityError',
    )
  })
  it.each(['manifest.json', 'document.json', assetPath(id), 'preview.png', 'checksums.json'])(
    'requires %s',
    async (key) => {
      const files = { ...entries }
      delete files[key]
      await expect(validate(files, 8192)).rejects.toThrow()
    },
  )
  it.each([
    ['version', 'manifest.json', { formatVersion: '7.0.0' }, 'unsupportedVersion'],
    ['features', 'manifest.json', { requiredFeatures: ['unsupported'] }, 'unsupportedFeature'],
    ['identifier', 'manifest.json', { format: 'BARA' }, 'invalidProject'],
    ['active layer', 'document.json', { activeLayerId: crypto.randomUUID() }, 'invalidProject'],
  ] as const)('rejects invalid %s', async (_, path, change, error) => {
    const files = { ...entries }
    files[path] = json({ ...JSON.parse(new TextDecoder().decode(files[path])), ...change })
    files['checksums.json'] = json(await checksums(files))
    await expect(validate(files, 8192)).rejects.toThrow(error)
  })
  it('rejects duplicate layer IDs, invalid dimensions and broken JSON', async () => {
    const layers = doc.layers.map((layer, order) => ({ ...layer, order, id: doc.layers[0]!.id }))
    await expect(validate({ ...entries, 'layers.json': json(layers) }, 8192)).rejects.toThrow()
    const data = JSON.parse(new TextDecoder().decode(entries['document.json']))
    await expect(
      validate({ ...entries, 'document.json': json({ ...data, width: 8193 }) }, 8192),
    ).rejects.toThrow()
    await expect(
      validate({ ...entries, 'document.json': new Uint8Array([123]) }, 8192),
    ).rejects.toThrow()
  })
  it('blocks unrecognized paths and disproportionate archives before decompression', () => {
    const bad = zipSync({ ...entries, '../illegal': new Uint8Array([1]) })
    expect(() => directory(new Uint8Array(bad).buffer)).toThrow()
    const bomb = zipSync({ ...entries, 'workspace.json': new Uint8Array(256 * 1024) })
    expect(() => directory(new Uint8Array(bomb).buffer)).toThrow('tooLarge')
  })
  it('rejects CRC mismatch and a malformed footer', async () => {
    const buffer = await file.arrayBuffer()
    const content = directory(buffer).find((p) => p.path === 'preview.png')!
    new Uint8Array(buffer)[content.start] = 0
    await expect(unpack(buffer)).rejects.toThrow('integrityError')
    await expect(unpack(buffer.slice(0, -1))).rejects.toThrow()
  })
  it('requires a safe project extension', () => {
    for (const name of ['../file.bcanvas', 'CON.bcanvas', 'f|o.bcanvas', '.bcanvas', 'x.png'])
      expect(validName(name)).toBe(false)
    expect(validName('하늘 1.bcanvas')).toBe(true)
  })
})

const state = useWorkspace.getState
const selected = () => current(state())!
afterEach(() => {
  for (const tab of state().tabs) state().close(tab.doc.id)
})
it('compares history states across undo, redo and a divergent edit during a save', () => {
  state().add(createDocument(spec))
  const first = selected()
  state().edit(first.doc.activeLayerId, 'Rename')
  const snapshot = selected()
  state().edit(first.doc.activeLayerId, false)
  state().patch(first.session, (t) => markSaved(t, snapshot, 100))
  expect(selected().doc.dirty).toBe(true)
  expect(selected().doc.savedRevision).toBe(2)
  state().history('undo')
  expect(selected().doc.dirty).toBe(false)
  state().history('undo')
  state().edit(first.doc.activeLayerId, 'Other')
  expect(selected().doc.dirty).toBe(true)
  expect(selected().future.length).toBe(0)
})
it('pins shared resources across duplicate, close and in-flight work', () => {
  let closed = 0
  const id = resources.add({
    close() {
      closed++
    },
  } as ImageBitmap)
  state().add(createDocument(spec, id))
  const original = selected()
  const unpin = resources.pin(original.doc)
  state().duplicate('Copy')
  const copy = selected()
  expect(copy.doc.projectId).not.toBe(original.doc.projectId)
  expect(copy.doc.id).not.toBe(original.doc.id)
  expect(copy.handle).toBeUndefined()
  state().close(original.doc.id)
  state().close(copy.doc.id)
  expect(closed).toBe(0)
  unpin()
  expect(closed).toBe(1)
})
it('releases an undone insertion after branching', () => {
  const id = resources.add({ close() {} } as ImageBitmap)
  state().add(createDocument(spec))
  state().insert(createDocument(spec, id).layers[1]!)
  state().history('undo')
  expect(resources.count).toBe(1)
  state().edit(selected().doc.activeLayerId, 'New layer name')
  expect(resources.count).toBe(0)
})

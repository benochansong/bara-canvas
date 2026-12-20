import { expect, it, describe } from 'vitest'
import { Binary } from '../engines/file/binary'
import { detect, identify } from '../engines/file/detection'
import { Names, safeStem } from '../engines/file/names'
import { defaults, formats, header } from '../engines/file/registry'
import { publicTags } from '../engines/file/metadata'
import { writePixels, bmp, tga } from '../engines/file/pixels'
import { writeTiff, tiff } from '../engines/file/tiff'
import { listLayers, recipe, targetSize } from '../engines/file/batch'
import { createDocument } from '../core/document/model'
import { layerDefaults } from '../core/layer/model'
import type { Tab } from '../stores/workspace'

describe('BARA File Engine', () => {
  it('keeps the native archive separate from flattened images', () => {
    expect(new Set(formats.map((f) => f.id)).size).toBe(12)
    expect(() => detect(new Uint8Array([80, 75, 3, 4]))).toThrow()
    expect(
      identify(header('jpeg', 2, 3), new File([], 'wrong.png', { type: 'image/png' })).mismatch,
    ).toBe(true)
    expect(() => header('png', 8193, 1)).toThrow('invalidSize')
  })
  it('normalizes Unicode paths, reserved names and collisions', () => {
    const n = new Names()
    expect(n.next('가나다', 'png')).toBe('가나다.png')
    expect(n.next('가나다', 'png')).toBe('가나다_001.png')
    expect(n.next('CON', 'jpeg')).toBe('_CON.jpg')
    expect(n.next('../a:b', 'bmp', ['..', 'c:'])).toBe('BARA/c_/_a_b.bmp')
    expect(safeStem('한'.repeat(255)).length).toBeLessThan(100)
    expect(safeStem('..')).toBe('BARA')
  })
  it('copies only approved fields by policy', () => {
    const meta = { gps: 'GPS', author: 'A', copyright: 'C', serial: 'camera' }
    expect(publicTags(defaults(), meta)).toEqual({ author: '', copyright: '' })
    expect(publicTags({ ...defaults(), policy: 'rightsOnly' }, meta)).toEqual({
      author: '',
      copyright: 'C',
    })
    expect(publicTags({ ...defaults(), policy: 'keepSupported' }, meta)).toEqual({
      author: 'A',
      copyright: 'C',
    })
  })
  const image = {
    width: 3,
    height: 2,
    data: new Uint8ClampedArray([
      255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255,
      255,
    ]),
  } as ImageData
  it('validates BMP padding and negative height', async () => {
    const bytes = new Uint8Array(await writePixels(image, defaults('bmp')).arrayBuffer())
    expect(bytes.length).toBe(78)
    expect(Array.from(bytes.slice(54, 57))).toEqual([255, 0, 0])
    const d = new Binary(bytes)
    d.w32(22, -2)
    expect(bmp(d).h.height).toBe(2)
    d.w32(10, 8)
    expect(() => detect(bytes)).toThrow()
  })
  for (const bottom of [true, false])
    for (const compression of [true, false])
      it('checks TGA origin ' + bottom + ' and RLE ' + compression, async () => {
        const b = new Uint8Array(
          await writePixels(image, { ...defaults('tga'), bottom, compression }).arrayBuffer(),
        )
        expect(detect(b)).toMatchObject({ format: 'tga', alpha: true })
        expect(b[17]).toBe(bottom ? 8 : 40)
        if (compression) {
          b[18] = 255
          expect(() => tga(new Binary(b)).pixels()).toThrow('decodeError')
        }
      })
  it('detects cyclic TIFF directories and corrupt Deflate strips', async () => {
    const b = new Uint8Array(await writeTiff(image, defaults('tiff', 300)).arrayBuffer())
    expect(detect(b)).toMatchObject({ format: 'tiff', ppi: 300, alpha: true })
    const d = new Binary(b)
    d.w32(10 + 14 * 12, 8)
    expect(() => detect(b)).toThrow()
    d.w32(10 + 14 * 12, 0)
    b[225] = 0
    b[b.length - 1] = b[b.length - 1]! ^ 32
    expect(() => tiff(b).pixels()).toThrow()
  })
  it('rejects truncated and unsupported headers without allocating bitmaps', () => {
    for (const tag of ['8BPS', 'BM', 'RIFF', 'GIF89a', 'II*', 'bogus', '\x89PNG'])
      expect(() => detect(new TextEncoder().encode(tag))).toThrow()
  })
  it('resolves groups, selected roots, visibility and texture sizing', () => {
    const doc = createDocument(
      { width: 48, height: 32, background: 'transparent', name: 'test', color: '' },
      'image',
    )
    const group = { ...layerDefaults('root', 48, 32), type: 'group' as const, resourceId: null }
    doc.layers[1]!.parentId = group.id
    doc.layers.push(group)
    const tab = { doc, selected: [group.id, doc.layers[1]!.id] } as Tab
    expect(listLayers(tab, 'selectedOnly', true)).toHaveLength(1)
    expect(listLayers(tab, 'eachGroup', false)[0]?.layer?.id).toBe(group.id)
    expect(listLayers(tab, 'eachLayer', true)[0]?.folders).toEqual(['root'])
    group.visible = false
    expect(listLayers(tab, 'visibleOnly', true)).toHaveLength(0)
    expect(targetSize(doc, { ...recipe(), power: true })).toEqual({ width: 64, height: 32 })
  })
})

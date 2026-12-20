import {
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  lstatSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { zipSync, unzipSync, strToU8 } from 'fflate'
import assert from 'node:assert/strict'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
assert.match(version, /^\d+\.\d+\.\d+-alpha$/)
const files = Object.create(null)
const entries = [
  'index.html',
  'THIRD_PARTY_NOTICES.txt',
  ...readdirSync('dist/assets').map((f) => 'assets/' + f),
]
for (const name of entries) {
  assert.match(
    name,
    /^(index\.html|THIRD_PARTY_NOTICES\.txt|assets\/[a-zA-Z0-9._-]+\.(?:wasm|js|woff2|css|webp|png|jpg|svg))$/,
  )
  const path = 'dist/' + name
  assert(lstatSync(path).isFile())
  files['app/' + name] = readFileSync(path)
}
assert(entries.some((n) => n.endsWith('.wasm')) && entries.some((n) => n.includes('.worker-')))
const html = files['app/index.html'].toString()
for (const [, asset] of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g))
  assert(files['app/' + asset], asset)
assert(!/(?:href|src)="(?:https?:|\/)/.test(html))
for (const [out, src] of Object.entries({
  RELEASE_NOTES: 'ALPHA_RELEASE_NOTES',
  KNOWN_ISSUES: 'KNOWN_ISSUES',
  USER_GUIDE_KO: 'USER_GUIDE_KO',
  USER_GUIDE_EN: 'USER_GUIDE_EN',
}))
  files[out + '.md'] = strToU8(
    readFileSync('docs/' + src + '.md', 'utf8').replace(
      /\]\((PHASE_\d+_REPORT\.md)\)/g,
      '](https://github.com/benochansong/bara-canvas/blob/main/docs/$1)',
    ),
  )
files['LICENSES/THIRD_PARTY_NOTICES.txt'] = files['app/THIRD_PARTY_NOTICES.txt']
files['README.md'] = strToU8(
  '# BARA CANVAS ' +
    version +
    ' · Web\n\nExtract the entire archive. From the folder containing app, serve it locally with Python 3 using the command below. Open http://127.0.0.1:4173/ in a current desktop Chrome or Edge browser. Keep the server running. Stop with Ctrl+C. Use Save As to keep separate .bcanvas files.\n\n압축 해제 후 app 폴더가 보이는 위치에서 Python 3으로 아래 명령을 실행하고 브라우저에서 위 주소를 여세요. HTML을 직접 열면 워커와 모듈을 사용할 수 없습니다. 종료 전에 .bcanvas로 직접 저장하세요.\n\n    python -m http.server 4173 --bind 127.0.0.1 --directory app\n\nSee USER_GUIDE_EN.md, USER_GUIDE_KO.md, KNOWN_ISSUES.md and LICENSES. This is a web build. No installation or account is required for the editor.\n',
)
for (const [key, data] of Object.entries(files)) {
  assert(data.length > 0 && !key.includes('..'))
  if (/\.(?:js|html|css|md|txt)$/.test(key))
    assert(
      !/[a-z]:[\\/]+Users[\\/]|file:\/\/|PRIVATE KEY-----|sourceMappingURL=|\.env\.local/i.test(
        Buffer.from(data).toString(),
      ),
      key,
    )
}
const packed = zipSync(files, { level: 6, mtime: new Date(2026, 0, 1) })
const write = (dir, name, data) => {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}
const dir = 'release/BARA-CANVAS-alpha'
for (const [name, data] of Object.entries(files)) write(dir, name, data)
const zip = 'BARA-CANVAS-' + version + '-web.zip'
write('release', zip, packed)
mkdirSync('.tmp', { recursive: true })
const temp = mkdtempSync('.tmp/unpacked-')
const extracted = unzipSync(readFileSync('release/' + zip))
assert.deepEqual(Object.keys(extracted).sort(), Object.keys(files).sort())
for (const [name, data] of Object.entries(extracted)) {
  assert(Buffer.from(data).equals(files[name]), name)
  write(temp, name, data)
}
const report = {
  version,
  zip,
  bytes: packed.length,
  count: Object.keys(files).length,
  app: temp + '/app',
  sha256: createHash('sha256').update(packed).digest('hex'),
}
writeFileSync('.tmp/package.json.info', JSON.stringify(report))
console.log(report)

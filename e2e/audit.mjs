import ts from 'typescript'
import { readdirSync, readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
const files = readdirSync('src', { recursive: true })
  .map((n) => 'src/' + n.replaceAll('\\', '/'))
  .filter((n) => /\.tsx?$/.test(n) && !n.startsWith('src/tests/'))
const graph = new Map(),
  packages = new Set(),
  findings = []
for (const path of files) {
  const source = readFileSync(path, 'utf8')
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest)
  const imports = []
  graph.set(path, imports)
  for (const stmt of tree.statements) {
    if (!ts.isImportDeclaration(stmt) && !ts.isExportDeclaration(stmt)) continue
    const code = stmt.moduleSpecifier?.text
    if (!code || stmt.importClause?.isTypeOnly || stmt.isTypeOnly) continue
    if (!code.startsWith('.')) {
      packages.add(code)
      continue
    }
    const base = posix.normalize(posix.join(posix.dirname(path), code))
    const node = files.find((n) =>
      ['.ts', '.tsx', '/index.ts', '/index.tsx'].some((s) => base + s === n),
    )
    if (node) imports.push(node)
  }
  const warnings = source.match(
    /@ts-(?:ignore|nocheck)|console\.log\(|\bfetch\(|XMLHttpRequest|sendBeacon|\bTODO\b|:\s*any\b/g,
  )
  if (warnings) findings.push({ path, warnings })
}
const seen = new Set(),
  cycles = []
function visit(file, stack = []) {
  if (stack.includes(file)) {
    cycles.push(stack.slice(stack.indexOf(file)).concat(file))
    return
  }
  if (seen.has(file)) return
  seen.add(file)
  for (const other of graph.get(file) ?? []) visit(other, [...stack, file])
}
for (const key of graph.keys()) visit(key)
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const pkg = json('package.json'),
  deps = []
for (const scope of ['dependencies', 'devDependencies']) {
  for (const name of Object.keys(pkg[scope])) {
    const path = 'node_modules/' + name
    const meta = json(path + '/package.json')
    deps.push([
      name,
      meta.version,
      meta.license,
      scope,
      readdirSync(path)
        .filter((f) => /^licen[sc]e/i.test(f))
        .join(','),
    ])
  }
}
const assets = existsSync('dist/assets')
  ? readdirSync('dist/assets').map((f) => [f, statSync('dist/assets/' + f).size])
  : []
const result = { files: files.length, cycles, packages: [...packages], findings, deps, assets }
mkdirSync('.tmp', { recursive: true })
writeFileSync('.tmp/audit-' + pkg.version + '.json', JSON.stringify(result, null, 2))
console.log(
  JSON.stringify({ modules: files.length, cycles: cycles.length, findings, packages: deps.length }),
)

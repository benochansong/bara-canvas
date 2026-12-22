import ts from 'typescript'
import { readdirSync, readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
const files = readdirSync('src', { recursive: true })
  .map((n) => 'src/' + n.replaceAll('\\', '/'))
  .filter((n) => /\.tsx?$/.test(n) && !n.startsWith('src/tests/'))
const controls = { total: 0, guarded: 0, review: [] }
const locales = new Map()
const graph = new Map(),
  packages = new Set(),
  findings = []
for (const path of files) {
  const source = readFileSync(path, 'utf8')
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest)
  function inspect(node) {
    if (
      path.endsWith('/i18n/messages.ts') &&
      ts.isVariableDeclaration(node) &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      const locale = node.name.getText(tree)
      const keys = new Set()
      for (const prop of node.initializer.properties) {
        const key = prop.name?.text
        if (
          !key ||
          keys.has(key) ||
          (ts.isStringLiteral(prop.initializer) && !prop.initializer.text.trim())
        )
          findings.push({ locale, key, problem: 'duplicate or blank translation' })
        keys.add(key)
      }
      locales.set(locale, keys)
    }
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      node.tagName.getText(tree) === 'button'
    ) {
      controls.total++
      const attrs = node.attributes.properties.map((a) =>
        ts.isJsxSpreadAttribute(a) ? 'spread' : a.name.getText(tree),
      )
      if (attrs.includes('disabled')) controls.guarded++
      if (!attrs.some((a) => /^(on|spread|disabled)/.test(a)))
        controls.review.push([
          path,
          tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
        ])
    }
    ts.forEachChild(node, inspect)
  }
  inspect(tree)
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
    /@ts-(?:ignore|nocheck)|console\.log\(|\bfetch\(|XMLHttpRequest|sendBeacon|\b(?:TODO|FIXME)\b|\balert\s*\(|onClick=\{\(\) => \{\}\}|:\s*any\b/g,
  )
  if (warnings) findings.push({ path, warnings })
}
for (const [locale, other] of [
  ['ko', 'en'],
  ['en', 'ko'],
]) {
  if (!locales.get(locale)?.size) throw Error('missing ' + locale)
  for (const key of locales.get(other))
    if (!locales.get(locale).has(key))
      findings.push({ locale, key, problem: 'missing translation' })
}
if (findings.some((f) => f.locale)) process.exitCode = 1
const translations = Object.fromEntries([...locales].map(([lang, keys]) => [lang, keys.size]))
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
const result = {
  controls,
  translations,
  files: files.length,
  cycles,
  packages: [...packages],
  findings,
  deps,
  assets,
}
mkdirSync('.tmp', { recursive: true })
writeFileSync('.tmp/audit-' + pkg.version + '.json', JSON.stringify(result, null, 2))
console.log(
  JSON.stringify({
    controls,
    translations,
    modules: files.length,
    cycles: cycles.length,
    findings,
    packages: deps.length,
  }),
)

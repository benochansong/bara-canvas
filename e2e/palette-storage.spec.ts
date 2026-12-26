import { test, expect } from '@playwright/test'
import { button } from './helpers'
test('F · IndexedDB stale writer, rollback and corrupt current snapshot recovery', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'File').waitFor()
  const result = await page.evaluate(async () => {
    const load = (s: string) => import('/src/core/chroma/palette/' + s + '.ts')
    const { Database, empty } = await load('storage'),
      { palette } = await load('model')
    const name = 'qa-' + crypto.randomUUID(),
      a = new Database(name),
      b = new Database(name)
    const one = empty([palette('One')]),
      two = empty([palette('Two')])
    await a.load(empty())
    await b.load(empty())
    await a.save(empty(), one)
    let stale = false
    try {
      await b.save(empty(), two)
    } catch {
      stale = true
    }
    const c = new Database(name),
      persisted = (await c.load(empty())).user[0].name
    await c.save(one, two)
    const db = await c.open()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('colors', 'readwrite')
      tx.objectStore('colors').put({ version: 1, user: [{ bad: true }] }, 'data')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const next = new Database(name),
      r = await next.load(empty())
    return { stale, persisted, old: r.user[0].name, recovered: next.recovered }
  })
  expect(result).toEqual({ stale: true, persisted: 'One', old: 'One', recovered: true })
})

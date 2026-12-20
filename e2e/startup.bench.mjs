import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
const browser = await chromium.launch({ channel: process.env.BARA_BROWSER || undefined })
const rows = []
const stage = process.argv[2] ?? 'after'
mkdirSync('.tmp', { recursive: true })
try {
  for (let i = 0; i < 5; i++) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const issues = []
    p.on('pageerror', (e) => issues.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text())
    })
    p.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
    })
    p.on('requestfailed', (r) => issues.push(r.failure()?.errorText))
    await p.addInitScript(() => {
      const watch = new MutationObserver(() => {
        if (document.querySelector('.start .primary')) {
          watch.disconnect()
          requestAnimationFrame(() => requestAnimationFrame(() => performance.mark('workspace')))
        }
      })
      watch.observe(document, { childList: true, subtree: true })
    })
    await p.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
    const row = await p.evaluate(() => ({
      first: performance.getEntriesByName('workspace')[0].startTime,
      load: performance.getEntriesByType('navigation')[0].loadEventEnd,
      js: performance
        .getEntriesByType('resource')
        .filter((r) => r.name.endsWith('.js'))
        .reduce((n, v) => n + v.decodedBodySize, 0),
      wasm: performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.wasm')).length,
    }))
    if (i === 0) await p.screenshot({ path: '.tmp/start-' + stage + '.png' })
    rows.push({ ...row, issues })
    await p.close()
  }
  console.log(JSON.stringify(rows))
  writeFileSync('.tmp/start-' + stage + '.json', JSON.stringify(rows))
} finally {
  await browser.close()
}

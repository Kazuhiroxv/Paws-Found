/**
 * Paws&Found 2.0 Phase 4A: the installable app, checked in Chrome.
 *
 *   PAWS_PW=<seeded password> npm run test:pwa
 *
 * Builds the site into .tmp/pwa-dist (base "/"), serves it with Vite's
 * preview server (which forwards /api to the Docker API like the dev
 * server), then:
 *
 *   PWA-1  the manifest loads and names the app, icons, colours, standalone
 *   PWA-2  Chrome reports no installability errors
 *   PWA-3  the service worker activates for the whole site
 *   PWA-4  offline, a page reload shows the app (cached shell), not Chrome's error
 *   PWA-5  ...and says the device is offline
 *   PWA-6  if the connection drops mid-form, it says why it cannot submit; Save draft disabled
 *   PWA-7  no /api response was ever put in a cache
 *   PWA-8  a route never visited, offline, still gets the app shell
 *
 * Needs the Docker API (docker compose up -d devdb api) and Chrome.
 */
/* global document, caches */
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { launchAgreed } from './privacy-agreed.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PASSWORD = process.env.PAWS_PW
const PORT = 4173
const BASE = `http://localhost:${PORT}`
const OUT = path.join(ROOT, '.tmp', 'pwa-dist')
if (!PASSWORD) {
  console.error('Set PAWS_PW to the password of the seeded accounts.')
  process.exit(2)
}

const results = []
const check = (id, what, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${what}${ok || !detail ? '' : `  (${detail})`}`)
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const built = spawnSync(process.execPath, [vite, 'build', '--outDir', OUT, '--emptyOutDir'], {
  cwd: ROOT, env: { ...process.env, VITE_BASE: '/' }, encoding: 'utf8',
})
if (built.status !== 0) {
  console.error(built.stderr.slice(-800))
  process.exit(1)
}
const server = spawn(process.execPath, [vite, 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], {
  cwd: ROOT, stdio: 'ignore',
})

let browser
try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(BASE + '/')).ok) break
    } catch {
      // not up yet
    }
    await pause(250)
  }
  browser = await launchAgreed(puppeteer, { executablePath: CHROME, headless: 'new' })
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' })

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]')
    return link ? (await fetch(link.href)).json() : null
  })
  check('PWA-1', 'The manifest names the app, its icons and colours, and opens standalone',
    manifest?.name === 'Paws&Found' && manifest.display === 'standalone' && manifest.start_url === './'
      && manifest.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')
      && manifest.icons?.some((i) => i.sizes === '192x192') && /^#[0-9a-f]{6}$/i.test(manifest.theme_color ?? ''),
    JSON.stringify(manifest)?.slice(0, 160))

  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  check('PWA-3', 'The service worker is active for the whole site', scope === BASE + '/', scope)

  const cdp = await page.createCDPSession()
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  check('PWA-2', 'Chrome reports no installability errors', installabilityErrors.length === 0,
    installabilityErrors.map((e) => e.errorId).join(', '))

  // Sign in and open the report form once while online, so its code is cached.
  const signedIn = await page.evaluate(async (pw) => {
    const me = await (await fetch('/api/auth/me', { credentials: 'include' })).json()
    const r = await fetch('/api/auth/login', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrf_token ?? '' },
      body: JSON.stringify({ email: 'maria.santos@example.com', password: pw }),
    })
    return r.status
  }, PASSWORD)
  if (signedIn !== 200) throw new Error(`sign-in failed: ${signedIn}`)
  // The connection drops while somebody is filling in the form.
  await page.goto(BASE + '/report/lost', { waitUntil: 'networkidle2' })
  await page.setOfflineMode(true)
  await page.waitForSelector('[data-offline-form]', { timeout: 8000 }).catch(() => {})
  const form = await page.evaluate(() => {
    const draft = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Save draft'))
    return { message: document.querySelector('[data-offline-form]')?.innerText ?? null, draftDisabled: draft?.disabled ?? null }
  })
  check('PWA-6', 'When the connection drops, the form says it cannot submit, and Save draft is disabled',
    (form.message ?? '').includes('reconnect to submit') && form.draftDisabled === true, JSON.stringify(form))

  // Offline, a reload of a page visited before. A fresh tab (same browser, so
  // the same service worker and sign-in): Chrome's offline emulation does not
  // reliably update navigator.onLine once it has been switched off and on in a
  // tab, which is a property of the emulation, not of the site.
  const second = await browser.newPage()
  await second.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await second.goto(BASE + '/explore', { waitUntil: 'networkidle2' })
  await second.setOfflineMode(true)
  await second.reload({ waitUntil: 'domcontentloaded' })
  await second.waitForSelector('[data-offline-notice]', { timeout: 8000 }).catch(() => {})
  const offlinePage = await second.evaluate(() => ({
    app: Boolean(document.querySelector('#root')?.children.length),
    notice: document.querySelector('[data-offline-notice]')?.innerText ?? null,
    chromeError: document.body.innerText.includes('ERR_INTERNET_DISCONNECTED'),
  }))
  check('PWA-4', 'Offline, a reload shows the app from the cache, not a browser error', offlinePage.app && !offlinePage.chromeError,
    JSON.stringify(offlinePage))
  check('PWA-5', '...and says the device is offline', (offlinePage.notice ?? '').includes("You're offline"), offlinePage.notice)

  const cached = await page.evaluate(async () => {
    const urls = []
    for (const key of await caches.keys()) {
      for (const request of await (await caches.open(key)).keys()) urls.push(request.url)
    }
    return urls
  })
  const apiCached = cached.filter((u) => u.includes('/api/'))
  check('PWA-7', 'No /api response was ever cached (report data stays off the device)', apiCached.length === 0 && cached.length > 0,
    `${cached.length} cached, api: ${apiCached.join(', ')}`)

  await page.goto(BASE + '/help', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await pause(1200)
  const unseen = await page.evaluate(() => Boolean(document.querySelector('#root')?.children.length)
    && !document.body.innerText.includes('ERR_INTERNET_DISCONNECTED'))
  check('PWA-8', 'A page never visited, offline, still opens the app shell', unseen)
  await page.setOfflineMode(false)
} catch (error) {
  console.error(error)
  results.push(false)
} finally {
  await browser?.close()
  server.kill()
}
const failed = results.filter((ok) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)

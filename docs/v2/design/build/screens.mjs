/* global console, process, setTimeout, localStorage, document, window, scrollY */
// Screenshots of the running application for the High-Fidelity Prototype section.
// Local development server and seeded demo data only; signs in with the demo role switcher.
// Usage: node docs/v2/design/build/screens.mjs
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const require = createRequire('C:/Projects/paws-and-found/package.json')
const puppeteer = require('puppeteer-core')
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'screens')
fs.mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BASE = 'http://localhost:5173'
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })

const ONLY = process.env.ONLY ? JSON.parse(process.env.ONLY) : null
const PLAN = [
  // [role, url, name, width, action]
  ['guest', '/', 'home', 1366],
  ['guest', '/explore', 'explore', 1366],
  ['guest', '/help', 'help', 1366],
  ['guest', '/login', 'login', 1366],
  ['guest', '/pet/25', 'gate', 1366],
  ['user', '/report/lost', 'form-photos', 1366],
  ['user', '/report/lost', 'form-validation', 1366, 'validate'],
  ['user', '/report/lost', 'form-confirm', 1366, 'confirm'],
  ['user', '/pet/25', 'detail', 1366],
  ['user', '/pet/25', 'detail-story', 1366, 'story'],
  ['user', '/dashboard', 'dashboard', 1366],
  ['user', '/dashboard/reports', 'my-reports', 1366],
  ['user', '/dashboard/matches', 'matches', 1366],
  ['staff', '/staff', 'staff-desk', 1366],
  ['staff', '/staff/review', 'staff-review-empty', 1366],
  ['staff', '/staff/matches', 'staff-matches', 1366],
  ['admin', '/admin', 'admin-overview', 1366],
  ['admin', '/admin/users', 'admin-users', 1366],
  ['admin', '/admin/analytics', 'admin-analytics', 1366],
  ['guest', '/', 'home-phone', 390],
  ['guest', '/explore', 'explore-phone', 390],
  ['user', '/pet/25', 'detail-phone', 390],
]

for (const [role, url, name, w, action] of PLAN) {
  if (ONLY && !ONLY.includes(name)) continue
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage()
  await p.setViewport({ width: 1366, height: 860 })
  await p.evaluateOnNewDocument(() => localStorage.setItem('paws:privacy-notice', '2026-10-03'))
  await p.goto(BASE + '/', { waitUntil: 'networkidle0' }); await sleep(300)
  if (role !== 'guest') { await p.select('aside select:has(option[value=guest])', role); await sleep(1500) }
  if (w !== 1366) await p.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  else await p.setViewport({ width: 1366, height: 860, deviceScaleFactor: 1.5 })
  await p.goto(BASE + url, { waitUntil: 'networkidle0' }); await sleep(1200)
  // Let reveal animations finish.
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) } window.scrollTo(0, 0) }); await sleep(1500)
  if (action === 'confirm') {
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/i.test(x.textContent.trim()))?.click()); await sleep(1200)
  }
  if (action === 'validate') {
    // Move to the pet step and press Continue with nothing filled in, to show the validation messages.
    const clickText = async (re) => p.evaluate((src) => { const r = new RegExp(src, 'i'); const el = [...document.querySelectorAll('button')].find((x) => r.test(x.textContent.trim())); el?.click(); return Boolean(el) }, re)
    await clickText('^(Continue|Skip)'); await sleep(900)
    await clickText('^Skip for now'); await sleep(900)
    await clickText('^Continue'); await sleep(1200)
  }
  if (action === 'story') {
    await p.evaluate(() => { const h = document.getElementById('story-heading'); window.scrollTo(0, h.getBoundingClientRect().top + scrollY - 140) }); await sleep(1200)
  }
  await p.addStyleTag({ content: 'aside:has(select option[value=guest]) { display: none !important }' })
  await p.screenshot({ path: path.join(out, name + '.png') })
  console.log('shot', name)
  await ctx.close()
}
await b.close()

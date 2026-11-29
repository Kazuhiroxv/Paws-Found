/* global console */
// Renders every diagram and wireframe in this folder to PNG (2x) with headless Chrome.
// Usage: node docs/v2/design/build/render.mjs
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const require = createRequire('C:/Projects/paws-and-found/package.json')
const puppeteer = require('puppeteer-core')
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'png')
fs.mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
for (const file of ['diagrams.html', 'wireframes.html']) {
  const page = await browser.newPage()
  await page.setViewport({ width: 1700, height: 1200, deviceScaleFactor: 2 })
  await page.goto(pathToFileURL(path.join(here, file)).href, { waitUntil: 'load' })
  await page.waitForSelector('body[data-ready="1"]')
  const ids = await page.$$eval('.diagram, .wf', (els) => els.map((e) => e.id))
  for (const id of ids) {
    const el = await page.$('#' + id)
    await el.screenshot({ path: path.join(out, id + '.png') })
    console.log('rendered', id)
  }
  await page.close()
}
await browser.close()

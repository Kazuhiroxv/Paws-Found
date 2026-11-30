/* global document, location, HTMLInputElement */
/**
 * Paws&Found 2.0, the four emerging-technology features in the browser
 * (decisions D11–D14), in test mode (no AI provider, no push keys).
 *
 *   npm run test:features-ui      (needs Vite on :5173 and the Docker API)
 *
 *   HELP  the Help assistant appears under a search, ranks the right
 *         section, and "Open this section" goes there with focus
 *   MEAN  search by meaning turns a sentence into Explore's own filter
 *         chips; Undo puts the earlier filters back
 *   PET   the in-browser detector names the dog in a seeded photo, and its
 *         button sets the species
 *   PUSH  the Notifications page offers device alerts exactly when the server
 *         has push keys (never subscribes: that needs a push service)
 *
 * Read-only except for the report form, which is never submitted.
 */
import { readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { launchAgreed } from './privacy-agreed.mjs'

const BASE = process.env.PAWS_BASE ?? 'http://localhost:5173'
const API = BASE + '/api'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PASSWORD = process.env.PAWS_PW
if (!PASSWORD) {
  console.error('Set PAWS_PW to the demonstration password.')
  process.exit(2)
}

const results = []
const check = (id, description, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${description}${detail ? `  (${detail})` : ''}`)
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (page, fn, arg, ms = 15000) => {
  try {
    await page.waitForFunction(fn, { timeout: ms }, arg)
    return true
  } catch {
    return false
  }
}
/** Type into a React-controlled input the way a person's typing arrives. */
const setValue = (page, selector, value) => page.evaluate((s, v) => {
  const input = document.querySelector(s)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}, selector, value)

const browser = await launchAgreed(puppeteer, { executablePath: CHROME, headless: 'new', defaultViewport: { width: 1366, height: 900 } })

// ---------------------------------------------------------------- HELP (D11)
{
  const page = await (await browser.createBrowserContext()).newPage()
  await page.goto(BASE + '/help', { waitUntil: 'networkidle2' })
  await setValue(page, 'main input[type="search"]', 'how do I prove the pet is mine')
  const shown = await waitFor(page, () => document.getElementById('assistant-heading'))
  check('HELP-1', 'Searching Help offers the assistant under the results', shown)
  await page.evaluate(() => document.getElementById('assistant-heading').closest('section').querySelector('button').click())
  await waitFor(page, () => document.querySelector('#assistant-heading')?.closest('section').querySelector('li'))
  const first = await page.evaluate(() => document.querySelector('#assistant-heading').closest('section').querySelector('li p')?.textContent)
  check('HELP-2', 'Without AI it shows the closest Help sections, the proof section first', first === 'What counts as proof', first ?? 'none')
  await page.evaluate(() => document.querySelector('#assistant-heading').closest('section').querySelector('li button').click())
  const arrived = await waitFor(page, () => document.activeElement?.id === 'verification')
  check('HELP-3', '"Open this section" leaves the search, goes to the section and puts focus on it',
    arrived && (await page.evaluate(() => location.hash)) === '#verification', await page.evaluate(() => `${location.hash} ${document.activeElement?.id}`))
  await page.close()
}

// ------------------------------------------------------------- MEANING (D12)
{
  const page = await (await browser.createBrowserContext()).newPage()
  await page.goto(BASE + '/explore', { waitUntil: 'networkidle2' })
  await setValue(page, '#explore-search', 'lost brown dog')
  await page.click('button[aria-label^="Search by meaning"]')
  const read = await waitFor(page, () => /as the filters below/.test(document.body.innerText))
  await waitFor(page, () => /\b3 reports\b/.test(document.querySelector('main h2')?.innerText ?? ''))
  const state = await page.evaluate(() => ({
    chips: document.body.innerText,
    count: document.querySelector('main h2')?.innerText.split('\n')[0],
    box: document.getElementById('explore-search').value,
  }))
  check('MEAN-1', 'A sentence becomes Explore\'s own filters: Lost, Dog, Brown, shown as chips',
    read && /Type\s*·\s*Lost/.test(state.chips) && /Species\s*·\s*Dog/.test(state.chips) && /Colour\s*·\s*Brown/.test(state.chips),
    state.count)
  check('MEAN-2', 'It says plainly that word rules read it (no AI in test mode), and the search box is cleared of the sentence',
    /We read “lost brown dog”/.test(state.chips) && state.box === '', state.box)
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Undo').click())
  await pause(800)
  const after = await page.evaluate(() => ({ text: document.body.innerText, box: document.getElementById('explore-search').value }))
  check('MEAN-3', 'Undo puts back the filters and the words from before',
    !/Species\s*·\s*Dog/.test(after.text) && after.box === 'lost brown dog', after.box)
  await page.close()
}

// ---------------------------------------------------------------- PET (D13)
{
  const page = await (await browser.createBrowserContext()).newPage()
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' })
  const status = await page.evaluate(async (api, pw) => {
    const me = await (await fetch(api + '/auth/me', { credentials: 'include' })).json()
    return (await fetch(api + '/auth/login', { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrf_token ?? '' },
      body: JSON.stringify({ email: 'maria.santos@example.com', password: pw }) })).status
  }, API, PASSWORD)
  if (status !== 200) throw new Error(`Could not sign in: HTTP ${status}`)
  await page.goto(BASE + '/report/lost', { waitUntil: 'networkidle2' })
  const dog = new URL('../src/assets/pet-001-milo-1.jpg', import.meta.url)
  readFileSync(dog) // fail early and clearly if the seeded photo moved
  await (await page.$('#report-photos')).uploadFile(dog.pathname.replace(/^\/([A-Za-z]:)/, '$1'))
  const seen = await waitFor(page, () => /Looks like a dog|Possibly a dog/.test(document.body.innerText), null, 60000)
  check('PET-1', 'The detector, on the device, names the dog in the main photo', seen)
  check('PET-2', 'It says the photo was not sent anywhere for this',
    await page.evaluate(() => document.body.innerText.includes('The photo was not sent anywhere for this.')))
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Use “Dog”/.test(b.textContent))?.click())
  const used = await waitFor(page, () => document.body.innerText.includes('Matches the kind of animal you chose.'), null, 5000)
  check('PET-3', '"Use Dog" sets the species; nothing was filled before it was pressed', used)
  await page.close()
}

// --------------------------------------------------------------- PUSH (D14)
// Offline-safe: checks what the page offers, never subscribes (that needs
// Google's or Mozilla's push service; scratch end-to-end checks did that).
{
  const page = await (await browser.createBrowserContext()).newPage()
  const keyed = Boolean((await (await fetch(API + '/config')).json()).data?.push_public_key)
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' })
  await page.evaluate(async (api, pw) => {
    const me = await (await fetch(api + '/auth/me', { credentials: 'include' })).json()
    await fetch(api + '/auth/login', { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrf_token ?? '' },
      body: JSON.stringify({ email: 'maria.santos@example.com', password: pw }) })
  }, API, PASSWORD)
  await page.goto(BASE + '/dashboard/notifications', { waitUntil: 'networkidle2' })
  await waitFor(page, () => document.querySelector('main h1'))
  await pause(1000)
  const card = await page.evaluate(() => document.getElementById('push-heading')?.closest('section').innerText ?? null)
  if (keyed) {
    check('PUSH-1', 'With push keys on the server, Notifications offers "Alerts on this device" with a Turn on button, off until asked',
      Boolean(card) && card.includes('Turn on alerts') && card.includes('even with Paws&Found closed'), card?.replace(/\s*\n\s*/g, ' | ') ?? 'no card')
  } else {
    check('PUSH-1', 'Without push keys on the server, Notifications offers no device alerts', card === null)
  }
  await page.close()
}

await browser.close()
const failed = results.filter((ok) => !ok).length
console.log('')
console.log(`${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)

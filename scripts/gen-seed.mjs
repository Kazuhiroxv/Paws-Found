// Generates database/seed.sql from the mock data the frontend has been using,
// so the database starts with exactly the demo the team already knows.
//
// The mock files are ES modules that import image assets and '@/constants'.
// Node cannot resolve either, so each file is rewritten into a temp module:
//   '@/constants'        -> the real file URL
//   '@/assets/foo.jpg'   -> the string "foo.jpg" (which is what image_path stores)

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

// Derived from this file's own location, not hard-coded: the folder is named
// differently on different machines, and a fixed path meant the generator only
// ran on the computer it was written on.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..').split(path.sep).join('/')
const TMP = path.join(process.env.TEMP || '.', 'pawsseed')
fs.mkdirSync(TMP, { recursive: true })

const constantsUrl = pathToFileURL(`${ROOT}/src/constants/index.js`).href

async function load(name) {
  let src = fs.readFileSync(`${ROOT}/src/mock/${name}.js`, 'utf8')
  src = src.replace(/from ['"]@\/constants['"]/g, `from '${constantsUrl}'`)
  src = src.replace(
    /import\s+(\w+)\s+from\s+['"]@\/assets\/([^'"]+)['"]\s*;?/g,
    (_m, id, file) => `const ${id} = ${JSON.stringify(file)};`,
  )
  const out = path.join(TMP, `${name}.mjs`)
  fs.writeFileSync(out, src)
  return import(pathToFileURL(out).href)
}

// --- SQL helpers -----------------------------------------------------------
const q = (v) =>
  v === null || v === undefined || v === ''
    ? 'NULL'
    : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`
const n = (v) => (v === null || v === undefined ? 'NULL' : Number(v))
const b = (v) => (v ? 'TRUE' : 'FALSE')
// '2026-08-11T03:41:00.000Z' -> '2026-08-11 03:41:00'
const ts = (v) => (v ? q(String(v).replace('T', ' ').replace(/\.\d+Z?$/, '').replace('Z', '')) : 'NULL')
const dateOnly = (v) => (v ? q(String(v).slice(0, 10)) : 'NULL')

// A real bcrypt hash from PHP, so login works the moment the API exists.
const DEMO_PASSWORD = 'demo1234'
const hash = execFileSync('C:/xampp/php/php.exe', [
  '-r',
  `echo password_hash('${DEMO_PASSWORD}', PASSWORD_DEFAULT);`,
]).toString().trim()

// --- Load ------------------------------------------------------------------
const { users } = await load('users')
const { petReports } = await load('petReports')
const { matches } = await load('matches')
const { notifications } = await load('notifications')
const { moderationCases } = await load('moderationCases')

// --- ID maps: mock uses strings, the schema uses AUTO_INCREMENT ints -------
// Reports and matches keep the number from their mock id, so 'report-009' is
// report_id 9 and the team can cross-reference the two datasets while
// debugging. The mock array is NOT in id order (report-009 was appended last),
// so position would have silently renumbered them.
const num = (id) => Number(String(id).split('-').pop())

// Users cannot use the suffix — 'user-001' and 'staff-001' would collide — so
// they are numbered by array order, which is already users, staff, admin.
const userId = new Map(users.map((u, i) => [u.id, i + 1]))
const reportId = new Map(petReports.map((r) => [r.id, num(r.id)]))
const matchId = new Map(matches.map((m) => [m.id, num(m.id)]))

// schema.sql seeds these in this exact order, so the ids are known.
const categoryId = { dog: 1, cat: 2, bird: 3, rabbit: 4, other: 5 }
const seededBreeds = [
  ['dog', 'Aspin (Philippine Native Dog)'], ['dog', 'Shih Tzu'],
  ['dog', 'Labrador Retriever'], ['dog', 'Chihuahua'],
  ['dog', 'Pomeranian'], ['dog', 'Golden Retriever'],
  ['cat', 'Puspin (Philippine Domestic Shorthair)'], ['cat', 'Persian'],
  ['cat', 'Siamese'], ['bird', 'Cockatiel'], ['bird', 'Lovebird'],
  ['rabbit', 'Holland Lop'],
  // Appended by this seed before migration 009, and since then listed in
  // schema.sql in these same positions, 13 and 14.
  ['dog', 'Beagle'], ['dog', 'German Shepherd'],
]
const breedId = new Map(seededBreeds.map(([sp, name], i) => [`${sp}|${name}`, i + 1]))

// Any breed in the reports that schema.sql did not seed gets appended.
const extraBreeds = []
let nextBreed = seededBreeds.length + 1
for (const r of petReports) {
  if (!r.breed) continue
  const key = `${r.species}|${r.breed}`
  if (!breedId.has(key)) {
    breedId.set(key, nextBreed)
    extraBreeds.push([nextBreed, categoryId[r.species] ?? 5, r.breed])
    nextBreed += 1
  }
}

// --- Build -----------------------------------------------------------------
const L = []
L.push('-- =============================================================================')
L.push('-- Paws&Found — seed data')
L.push('--')
L.push('-- GENERATED from src/mock/ by scripts/gen-seed.mjs. Do not hand-edit: change')
L.push('-- the mock data and regenerate, so the frontend demo and the database stay')
L.push('-- identical.')
L.push('--')
L.push('-- Run AFTER database/schema.sql, which creates the tables and seeds the')
L.push('-- categories and breeds this file depends on.')
L.push('--')
L.push(`-- Every demo account's password is "${DEMO_PASSWORD}" (bcrypt via PHP's`)
L.push('-- password_hash). Fictional accounts for demonstration only.')
L.push('-- =============================================================================')
L.push('')
L.push('USE pawsandfound;')
L.push('')
L.push('-- Re-runnable: clear in reverse dependency order first.')
L.push('--')
L.push('-- audit_logs and login_attempts are cleared here rather than left to')
L.push('-- cascade. login_attempts would go with its account anyway, but')
L.push('-- audit_logs is ON DELETE SET NULL — the trail deliberately outlives the')
L.push('-- accounts it describes — so reseeding would otherwise leave every')
L.push('-- previous run\'s sign-ins behind. Resetting the demonstration should')
L.push('-- produce the same database every time, including an empty log.')
// V2 Phase 3: AI calls and their cached answers belong to the demo run
// that made them (ai_requests is ON DELETE SET NULL, like audit_logs).
// image_embeddings goes with report_images.
L.push('DELETE FROM ai_cache;')
L.push('DELETE FROM ai_requests;')
L.push('DELETE FROM user_activity_logs;')
L.push('DELETE FROM user_sessions;')
L.push('DELETE FROM report_drafts;')
L.push('DELETE FROM publication_logs;')
L.push('DELETE FROM audit_logs;')
L.push('DELETE FROM login_attempts;')
L.push('DELETE FROM privacy_consents;')
L.push('DELETE FROM moderation_cases;')
L.push('DELETE FROM notifications;')
L.push('DELETE FROM status_logs;')
L.push('DELETE FROM match_signals;')
L.push('DELETE FROM match_claims;')
L.push('DELETE FROM report_images;')
L.push('DELETE FROM pet_reports;')
L.push('DELETE FROM locations;')
L.push('DELETE FROM users;')
L.push('')

if (extraBreeds.length) {
  L.push('-- Breeds present in the demo data but not seeded by schema.sql.')
  L.push('-- INSERT IGNORE so this file stays re-runnable: schema.sql owns the first')
  L.push('-- twelve breeds and this seed does not delete them.')
  L.push('INSERT IGNORE INTO pet_breeds (breed_id, category_id, breed_name) VALUES')
  L.push(extraBreeds.map(([id, cat, name]) => `  (${id}, ${cat}, ${q(name)})`).join(',\n') + ';')
  L.push('')
}

// users
L.push('-- 10 accounts: 7 community members, 2 coordinators, 1 administrator.')
// first_name and last_name, not full_name: since migration 008 full_name is a
// column the database generates from the two, and cannot be written.
// admin_level since migration 012: the one administrator is a Super
// Administrator (chk_users_admin_level requires a level for role = admin).
L.push('INSERT INTO users (user_id, first_name, last_name, email, password_hash, contact_number, role, admin_level, account_status, preferred_location, created_at, email_verified_at) VALUES')
L.push(users.map((u, i) =>
  `  (${i + 1}, ${q(u.firstName)}, ${q(u.lastName)}, ${q(u.email)}, ${q(hash)}, ${q(u.phone)}, ${q(u.role)}, ${u.role === 'admin' ? "'super_admin'" : 'NULL'}, ` +
    // email_verified_at repeats created_at. Since migration 005 an unverified
    // address cannot sign in, and this file is re-imported on every audit run:
    // leaving it NULL would lock every demonstration account out, administrators
    // included, with the recovery path being email these addresses never receive.
    `${q(u.accountStatus ?? 'active')}, ${q(u.preferredLocation)}, ` +
    `${ts(u.createdAt) === 'NULL' ? 'CURRENT_TIMESTAMP' : ts(u.createdAt)}, ` +
    `${ts(u.createdAt) === 'NULL' ? 'CURRENT_TIMESTAMP' : ts(u.createdAt)})`
).join(',\n') + ';')
L.push('')

// Every account carries the acknowledgement it would have given when it
// registered. Without this, a reseeded demonstration shows ten accounts and no
// consent on file — which reads as a bug in the very thing the consent record
// exists to prove.
L.push('-- The privacy acknowledgement each demonstration account gave when it')
L.push('-- registered, dated to the account rather than to today.')
L.push('INSERT INTO privacy_consents (user_id, notice_version, consented_at) VALUES')
L.push(users.map((u, i) =>
  `  (${i + 1}, '2026-09-23', ${ts(u.createdAt) === 'NULL' ? 'CURRENT_TIMESTAMP' : ts(u.createdAt)})`
).join(',\n') + ';')
L.push('')
// And the agreement to the current notice (2026-12-05), given the morning after
// it took effect, so the Privacy Notice dialog does not stop the demo accounts.
L.push("-- And each account's agreement to the current notice (2026-12-05), so the")
L.push('-- demonstration accounts are not stopped by the Privacy Notice dialog. The')
L.push('-- privacy tests take one account back to the older agreement themselves.')
L.push('INSERT INTO privacy_consents (user_id, notice_version, consented_at) VALUES')
L.push(users.map((u, i) => `  (${i + 1}, '2026-12-05', '2026-12-05 09:${String(10 + i).padStart(2, '0')}:00')`).join(',\n') + ';')
L.push('')

// The PSGC code of each report's city (migration 009), found the way the
// migration finds it for a database that already exists: the province by
// name, then the city by name, either exactly or without "City of " in front
// and " City" behind ("Makati City" -> "City of Makati"). The reference rows
// are the ones schema.sql holds, read from database/reference/.
const readCsv = (file) => {
  const lines = fs.readFileSync(`${ROOT}/database/reference/${file}`, 'utf8')
    .split(/\r?\n/).filter((line) => line && !line.startsWith('#'))
  const header = lines.shift().split(',')
  return lines.map((line) => Object.fromEntries(line.split(',').map((v, i) => [header[i], v])))
}
const areaCode = new Map(readCsv('ph-areas.csv').map((p) => [p.area_name.toLowerCase(), p.area_code]))
const placeKey = (name) => name.trim().toLowerCase().replace(/^city of /, '').replace(/ city$/, '')
const psgcCities = readCsv('ph-cities.csv')
function cityCodeOf(location) {
  const province = areaCode.get(location.province.trim().toLowerCase())
  const inProvince = psgcCities.filter((c) => c.area_code === province)
  const exact = inProvince.filter((c) => c.city_name.toLowerCase() === location.city.trim().toLowerCase())
  const keyed = inProvince.filter((c) => placeKey(c.city_name) === placeKey(location.city))
  const found = exact.length === 1 ? exact : keyed
  if (found.length !== 1) throw new Error(`No single PSGC place for ${location.city}, ${location.province}`)
  return found[0].city_code
}

// locations — one per report, numbered by the report's own id. The report
// row below points at location_id = report_id, so numbering these by their
// position in the file instead put 17 of 32 reports at another report's
// place wherever src/mock/ is not in id order (report-010 sits before 008).
L.push('-- One location per report. Coordinates are barangay-level (approximate).')
L.push('INSERT INTO locations (location_id, label, city, province, city_code, latitude, longitude, `precision`) VALUES')
L.push(petReports.map((r) => {
  const l = r.location
  return `  (${reportId.get(r.id)},${q(l.label)}, ${q(l.city)}, ${q(l.province)}, ${q(cityCodeOf(l))}, ${n(l.lat)}, ${n(l.lng)}, ${q(l.precision ?? 'approximate')})`
}).join(',\n') + ';')
L.push('')

// pet_reports
L.push('-- 24 reports across both types, five species, four statuses and many regions.')
// publication_status (migration 010): every demonstration report is public,
// except report-009, which moderation removed.
L.push('INSERT INTO pet_reports (report_id, user_id, category_id, breed_id, location_id, report_type, status, publication_status, pet_name, pet_size, pet_sex, primary_color, secondary_color, distinct_features, description, has_collar, pet_condition, incident_date, incident_time, allow_platform_contact, show_phone, show_email, created_at, updated_at) VALUES')
L.push(petReports.map((r) => {
  const id = reportId.get(r.id)
  const cp = r.contactPreferences ?? {}
  const bId = r.breed ? breedId.get(`${r.species}|${r.breed}`) ?? 'NULL' : 'NULL'
  const collar = r.hasCollar === 'yes' || r.hasCollar === 'no' ? r.hasCollar : 'unknown'
  const created = r.statusHistory?.[0]?.createdAt ?? r.incidentDate
  return `  (${id}, ${userId.get(r.reporterId)}, ${categoryId[r.species] ?? 5}, ${bId}, ${id}, ` +
    `${q(r.reportType)}, ${q(r.status)}, ${q(r.publicationStatus ?? 'published')}, ${q(r.petName)}, ${q(r.size)}, ${q(r.sex ?? 'unknown')}, ` +
    `${q(r.primaryColor)}, ${q(r.secondaryColor)}, ${q(r.distinctiveMarkings)}, ${q(r.description)}, ` +
    `${q(collar)}, ${q(r.condition)}, ${dateOnly(r.incidentDate)}, ${r.incidentTime ? q(r.incidentTime + ':00') : 'NULL'}, ` +
    `${b(cp.allowPlatformContact)}, ${b(cp.showPhone)}, ${b(cp.showEmail)}, ${ts(created)}, ${ts(r.updatedAt ?? created)})`
}).join(',\n') + ';')
L.push('')

// Where the in-browser pet detector saw the animal in each seed photo (x,y,width,height as
// fractions; D18). Measured once with src/utils/petDetector.js on 5 Dec 2026; a photo it
// found nothing in is left out and stays whole.
const PET_BOXES = {
  'pet-001-milo-1.jpg': '0.0350,0.0756,0.7275,0.8478',
  'pet-001-milo-2.jpg': '0.0000,0.0500,0.8650,0.9333',
  'pet-002-dog.jpg': '0.1642,0.0911,0.6125,0.8156',
  'pet-003-kitkat.jpg': '0.1592,0.0544,0.5350,0.8311',
  'pet-004-cat.jpg': '0.2733,0.1389,0.5333,0.7111',
  'pet-005-bantay.jpg': '0.0633,0.1778,0.7850,0.8156',
  'pet-006-bird.jpg': '0.4300,0.1856,0.1817,0.4933',
  'pet-007-mochi.jpg': '0.2117,0.0778,0.7567,0.9167',
  'pet-010-cat.jpg': '0.2450,0.2289,0.5542,0.5133',
  'pet-008-coco.jpg': '0.2075,0.0922,0.6125,0.7844',
  'pet-011-nala.jpg': '0.2475,0.1156,0.5242,0.8489',
  'pet-012-dog.jpg': '0.1267,0.3111,0.8317,0.5778',
  'pet-013-ming.jpg': '0.1858,0.1956,0.6725,0.6989',
  'pet-014-brownie.jpg': '0.3283,0.1156,0.4242,0.8644',
  'pet-015-cat.jpg': '0.2225,0.1589,0.6000,0.7256',
  'pet-016-bunbun.jpg': '0.1925,0.0922,0.5567,0.7844',
  'pet-018-simba.jpg': '0.1967,0.1722,0.4758,0.8167',
  'pet-019-bird.jpg': '0.3000,0.1744,0.3633,0.6733',
  'pet-020-miso.jpg': '0.1458,0.2111,0.6975,0.4578',
  'pet-021-dog.jpg': '0.2767,0.1311,0.4942,0.8011',
  'pet-022-cookie.jpg': '0.1758,0.1322,0.5650,0.6711',
  'pet-023-cat.jpg': '0.0000,0.0278,0.9808,0.9433',
  'pet-024-tabby.jpg': '0.2900,0.2944,0.3050,0.2333',
  'pet-009-rex.png': '0.0163,0.1478,0.9543,0.7553',
  'pet-025-chico.png': '0.2838,0.0525,0.5345,0.9346',
  'pet-026-dog.png': '0.1285,0.0617,0.7134,0.9328',
  'pet-027-pilo.png': '0.2804,0.0239,0.5035,0.9512',
  'pet-028-cat.png': '0.1402,0.0138,0.6982,0.9715',
  'pet-029-sabel.png': '0.2044,0.0820,0.6105,0.9171',
  'pet-030-rabbit.png': '0.5352,0.2799,0.2286,0.5230',
  'pet-031-tuna.png': '0.0214,0.1197,0.8419,0.8738',
  'pet-032-dog.png': '0.1616,0.1989,0.3239,0.6234',
}

// report_images
const images = []
petReports.forEach((r) => {
  ;(r.photos ?? []).forEach((p) => {
    if (!p.url) return // report-009 (the scam report) was filed with no photo
    images.push([reportId.get(r.id), p.url, p.alt, p.isPrimary, PET_BOXES[p.url] ?? null])
  })
})
L.push(`-- ${images.length} photographs. report-009 has none: the scam report was filed`)
L.push('-- without one, which is part of why it was flagged.')
L.push('INSERT INTO report_images (report_id, image_path, alt_text, is_primary_photo, pet_box) VALUES')
L.push(images.map(([rid, url, alt, prim, box]) =>
  `  (${rid}, ${q(url)}, ${q(alt)}, ${b(prim)}, ${box ? q(box) : 'NULL'})`).join(',\n') + ';')
L.push('')

// match_claims
L.push('-- Possible pairings, with the score the matching algorithm produced.')
L.push('INSERT INTO match_claims (match_id, lost_report_id, found_report_id, submitted_by_user_id, reviewed_by_user_id, match_score, match_status, proof_notes, staff_notes, created_at, updated_at) VALUES')
L.push(matches.map((m) =>
  `  (${matchId.get(m.id)}, ${reportId.get(m.lostReportId)}, ${reportId.get(m.foundReportId)}, ` +
  `${m.submittedByUserId ? userId.get(m.submittedByUserId) : 'NULL'}, ` +
  `${m.reviewedByStaffId ? userId.get(m.reviewedByStaffId) : 'NULL'}, ` +
  `${n(m.score)}, ${q(m.status)}, ${q(m.proofNotes)}, ${q(m.staffNotes)}, ${ts(m.createdAt)}, ${ts(m.updatedAt)})`
).join(',\n') + ';')
L.push('')

// match_signals
const signals = []
matches.forEach((m) => {
  ;(m.signals ?? []).forEach((s) =>
    signals.push([matchId.get(m.id), s.key, s.matched, s.weight, s.detail]))
})
L.push('-- Why each match scored what it scored — one row per compared characteristic.')
L.push('-- This is what makes the matching explainable rather than a black box.')
L.push('INSERT INTO match_signals (match_id, signal_key, is_matched, weight, detail) VALUES')
L.push(signals.map(([mid, key, matched, weight, detail]) =>
  `  (${mid}, ${q(key)}, ${b(matched)}, ${n(weight)}, ${q(detail)})`).join(',\n') + ';')
L.push('')

// status_logs
const logs = []
petReports.forEach((r) => {
  let previous = null
  ;(r.statusHistory ?? []).forEach((e) => {
    logs.push([reportId.get(r.id), e.actorId ? userId.get(e.actorId) : null, previous, e.status, e.note, e.createdAt])
    previous = e.status
  })
})
L.push('-- Case history. Appended to, never overwritten, so a case stays auditable.')
L.push('INSERT INTO status_logs (report_id, updated_by_user_id, previous_status, new_status, note, created_at) VALUES')
L.push(logs.map(([rid, uid, prev, next, note, at]) =>
  `  (${rid}, ${uid ?? 'NULL'}, ${q(prev)}, ${q(next)}, ${q(note)}, ${ts(at)})`).join(',\n') + ';')
L.push('')

// publication_logs — only where something was decided. The other reports are
// published with no row: they were public before review existed (010).
const publicationLogs = []
petReports.forEach((r) => {
  ;(r.publicationHistory ?? []).forEach((e) => {
    publicationLogs.push([reportId.get(r.id), e.actorId ? userId.get(e.actorId) : null, e.previous ?? null, e.state, e.note, e.createdAt])
  })
})
L.push('-- Publication decisions: submitted, approved, rejected, removed (migration 010).')
L.push('INSERT INTO publication_logs (report_id, actor_user_id, previous_state, new_state, note, created_at) VALUES')
L.push(publicationLogs.map(([rid, uid, prev, next, note, at]) =>
  `  (${rid}, ${uid ?? 'NULL'}, ${q(prev)}, ${q(next)}, ${q(note)}, ${ts(at)})`).join(',\n') + ';')
L.push('')

// notifications
L.push('-- Notifications for members and coordinators.')
L.push('INSERT INTO notifications (user_id, notification_type, title, body, report_id, match_id, is_read, created_at) VALUES')
L.push(notifications.map((x) =>
  `  (${userId.get(x.userId)}, ${q(x.type)}, ${q(x.title)}, ${q(x.body)}, ` +
  `${x.reportId ? reportId.get(x.reportId) : 'NULL'}, ${x.matchId ? matchId.get(x.matchId) : 'NULL'}, ` +
  `${b(x.isRead)}, ${ts(x.createdAt)})`).join(',\n') + ';')
L.push('')

// moderation_cases
L.push('-- Community flags for an administrator to decide on.')
L.push('INSERT INTO moderation_cases (report_id, reported_by_user_id, reason, details, case_status, resolved_by_admin_id, resolution_note, created_at) VALUES')
L.push(moderationCases.map((c) =>
  `  (${reportId.get(c.reportId)}, ${c.reportedByUserId ? userId.get(c.reportedByUserId) : 'NULL'}, ` +
  `${q(c.reason)}, ${q(c.details)}, ${q(c.status)}, ` +
  `${c.resolvedByAdminId ? userId.get(c.resolvedByAdminId) : 'NULL'}, ` +
  `${q(c.resolutionNote)}, ${ts(c.createdAt)})`).join(',\n') + ';')
L.push('')

fs.writeFileSync(`${ROOT}/database/seed.sql`, L.join('\n'))

console.log('users            ', users.length)
console.log('locations        ', petReports.length)
console.log('pet_reports      ', petReports.length)
console.log('report_images    ', images.length)
console.log('match_claims     ', matches.length)
console.log('match_signals    ', signals.length)
console.log('status_logs      ', logs.length)
console.log('notifications    ', notifications.length)
console.log('moderation_cases ', moderationCases.length)
console.log('extra breeds     ', extraBreeds.length, extraBreeds.map((e) => e[2]).join(', '))
console.log('\nwrote database/seed.sql')

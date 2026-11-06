/**
 * P1-01: the edit page crashed with "Cannot read properties of null (reading
 * 'trim')" on any report with a photograph stored without a description.
 *
 *   npm run test:contract
 *
 * The database stores no description as NULL; the API passes NULL on; the
 * service handed it to the form; and `toReportInput()` calls
 * `photo.alt.trim()` when the edit is saved. These tests run that exact chain
 * — the real service mapping, the real form model — on an API row whose
 * photograph has `alt: null`.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { photosFromApi } from '@/services/reportPhotos'
import { toReportInput, valuesFromReport } from '@/components/report-form/reportFormModel'

const urls = { assetUrl: (name) => `/api/uploads/${name}`, apiUrl: (path) => `/api/${path}` }

/** A report as the edit page has it after petService mapped the API row. */
function reportWithPhotos(apiPhotos) {
  return {
    id: 12,
    reportType: 'lost',
    petName: 'Milo',
    species: 'dog',
    breed: 'Beagle',
    sex: 'male',
    size: 'medium',
    primaryColor: 'Brown',
    secondaryColor: '',
    distinctiveMarkings: 'Notched left ear',
    description: 'Last seen near the covered court, wearing a red collar.',
    incidentDate: '2026-09-20',
    incidentTime: '',
    condition: '',
    hasCollar: 'yes',
    location: { label: 'Near the covered court', areaCode: '1300000000', cityCode: '1381100000',
      province: 'Metro Manila', city: 'Pasay City', lat: null, lng: null },
    contactPreferences: { allowPlatformContact: true, showEmail: false },
    photos: photosFromApi({ report_id: 12, photos: apiPhotos }, urls),
  }
}

test('a photograph stored with no description (alt NULL) reaches the form as an empty string', () => {
  const [photo] = photosFromApi({ photos: [{ image_id: 7, path: 'a.webp', alt: null, is_primary: true }] }, urls)
  assert.equal(photo.alt, '')
})

test('the edit form saves a report whose photograph has alt NULL (the original crash)', () => {
  const report = reportWithPhotos([{ image_id: 7, path: 'a.webp', alt: null, is_primary: true }])
  const values = valuesFromReport(report)
  let input
  assert.doesNotThrow(() => {
    input = toReportInput(values, 1)
  })
  // No description of its own: the form's generated one is used, as on filing.
  assert.ok(input.photos[0].alt.length > 0)
})

test('a photograph that has a description keeps it unchanged', () => {
  const report = reportWithPhotos([
    { image_id: 7, path: 'a.webp', alt: null, is_primary: true },
    { image_id: 8, path: 'b.webp', alt: 'Milo asleep on the sofa', is_primary: false },
  ])
  const input = toReportInput(valuesFromReport(report), 1)
  assert.equal(input.photos[1].alt, 'Milo asleep on the sofa')
})

test('the list row (primary photo only) is normalised the same way', () => {
  const [photo] = photosFromApi({ report_id: 3, primary_image: 'c.webp', primary_image_alt: null }, urls)
  assert.equal(photo.alt, '')
})

test('a private photograph is addressed through the API, never the public uploads folder', () => {
  const [photo] = photosFromApi(
    { photos: [{ image_id: 9, path: null, url: 'reports/12/photo-file?image=9', alt: 'x', is_primary: true }] },
    urls,
  )
  assert.equal(photo.url, '/api/reports/12/photo-file?image=9')
})

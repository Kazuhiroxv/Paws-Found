/**
 * Pet report data access.
 *
 * This is the only way the UI reads or writes lost/found reports — components
 * never import from `src/mock/`. These call the PHP API; the boundary is why
 * moving off mock data changed nothing above it (CLAUDE.md §9).
 */

import { REPORT_STATUSES, REPORT_TYPES } from '@/constants'
import { NotFoundError } from './errors'
import { apiFetch, apiUrl, assetUrl, queryString } from './api'
import { photosFromApi, revisionPhotosFromApi } from './reportPhotos'
import { t } from '@/i18n'
import { petBoxOf } from '@/utils/petDetector'
import { errorText } from '@/i18n/apiErrors'

/**
 * Turn an API report into the shape the components already use.
 *
 * The mapping lives here, in the service, which is the whole point of the
 * boundary: the API speaks snake_case with integer ids, the components keep
 * reading `report.petName` and `report.photos[0].url`, and neither has to know
 * about the other (CLAUDE.md §9).
 */
function fromApi(row) {
  return {
    id: row.report_id,
    reportType: row.report_type,
    status: row.status,
    // Whether the public may see it (Correction 4). Absent from a guest's
    // list rows, which are only ever published ones.
    publicationStatus: row.publication_status ?? 'published',
    contentVersion: row.content_version ?? null,
    // Who decided what, and why — sent only to the reporter and coordinators.
    publicationHistory: (row.publication_history ?? []).map((entry) => ({
      id: `pub-${entry.log_id}`,
      previous: entry.previous_state,
      state: entry.new_state,
      note: entry.note ?? '',
      actor: entry.actor,
      createdAt: entry.created_at,
    })),
    petName: row.pet_name,
    species: row.species,
    breed: row.breed ?? '',
    sex: row.sex,
    size: row.size,
    primaryColor: row.primary_color ?? '',
    secondaryColor: row.secondary_color ?? '',
    distinctiveMarkings: row.distinct_features ?? '',
    description: row.description ?? '',
    incidentDate: row.incident_date,
    // MySQL returns TIME as 'HH:MM:SS'; the interface shows 'HH:MM'.
    incidentTime: row.incident_time ? row.incident_time.slice(0, 5) : '',
    condition: row.condition ?? '',
    hasCollar: row.has_collar ?? 'unknown',
    location: {
      label: row.location?.label ?? '',
      city: row.location?.city ?? '',
      province: row.location?.province ?? '',
      // The PSGC codes the place was chosen by (Correction 3). Empty for a
      // report filed before the place lists whose place was not identified.
      cityCode: row.location?.city_code ?? '',
      areaCode: row.location?.area_code ?? '',
      lat: row.location?.lat ?? null,
      lng: row.location?.lng ?? null,
      precision: 'approximate',
    },
    reporterId: row.reporter?.user_id ?? row.reporter_id ?? null,
    reporter: row.reporter ?? null,
    // The authoritative preference when the API gives it to us, which it does
    // for whoever may edit the report. Never inferred from whether a phone
    // number happened to come back: the number is optional, so an account
    // without one made `show_phone = 1` look like `false`, and an untouched
    // edit then saved that. Masked value and stored preference are two
    // different things.
    //
    // The fallback is for the public payload, which deliberately carries no
    // preferences. Nothing reads it in an edit context.
    //
    // No phone preference: a phone number is never shown on a report
    // (Correction 3), and the server ignores the old setting.
    contactPreferences: {
      allowPlatformContact:
        row.contact_preferences?.allow_platform_contact ??
        row.reporter?.accepts_messages ??
        true,
      showEmail: row.contact_preferences?.show_email ?? Boolean(row.reporter?.email),
    },
    // Normalised in reportPhotos.js: never a null description (P1-01), and a
    // private photograph addressed through the API.
    photos: photosFromApi(row, { assetUrl, apiUrl }),
    // Changes to a published report waiting for review (V2 Phase 1). Sent only
    // to the reporter, coordinators and administrators.
    pendingRevision: row.pending_revision
      ? {
          revisionId: row.pending_revision.revision_id,
          revisionNumber: row.pending_revision.revision_number,
          editCount: row.pending_revision.edit_count,
          submittedAt: row.pending_revision.submitted_at,
          updatedAt: row.pending_revision.updated_at,
          proposedChanges: row.pending_revision.proposed_changes ?? {},
          changes: (row.pending_revision.changes ?? []).map((change) => ({
            field: change.field,
            imageId: change.image_id ?? null,
            approved: change.approved,
            proposed: change.proposed,
          })),
          newPhotos: revisionPhotosFromApi(row.pending_revision.new_photos, { apiUrl }),
          blockedBy: row.pending_revision.blocked_by ?? null,
        }
      : null,
    revisions: (row.revisions ?? []).map((entry) => ({
      id: `rev-${entry.revision_id}`,
      number: entry.revision_number,
      status: entry.status,
      submittedAt: entry.submitted_at,
      reviewedAt: entry.reviewed_at,
      note: entry.note ?? '',
      reviewer: entry.reviewer,
    })),
    statusHistory: (row.history ?? []).map((entry) => ({
      id: `log-${entry.log_id}`,
      status: entry.new_status,
      note: entry.note ?? '',
      createdAt: entry.created_at,
      actorId: entry.actor_name ?? null,
      actorName: entry.actor_name ?? null,
    })),
    updatedAt: row.updated_at,
    // When it was filed. Like updatedAt, sent only to a signed-in viewer.
    createdAt: row.created_at ?? null,
  }
}

/**
 * List one page of reports, newest first, with the paging figures.
 *
 *
 * Every filter is optional, and they combine with AND. Keep it that way — a
 * caller that passes nothing must still get everything.
 *
 * `query` accepts:
 *   text        free text across name, breed, colours, markings, description, place
 *   reportType  'lost' | 'found'
 *   status      one of REPORT_STATUSES
 *   species     one of SPECIES
 *   size        one of PET_SIZES
 *   color       a listed colour (exact), matched against either colour field
 *   areaCode  PSGC code of a province (or Metro Manila)
 *   cityCode    PSGC code of a city or municipality
 *   city        substring of the city's name, for links that name one
 *   dateFrom    incident on or after this ISO date
 *   dateTo      incident on or before this ISO date
 *   reporterId  reports filed by one user
 *   sort        'newest' (default) | 'oldest'
 *   page        which page to return, 1-based
 *   perPage     rows per page (the API caps this at 50)
 *   limit       cap the number returned, for callers that want a short list
 */
export async function getReportsPage(query = {}) {
  const search = queryString({
    q: query.text,
    type: query.reportType,
    status: query.status,
    species: query.species,
    size: query.size,
    city: query.city,
    area_code: query.areaCode,
    city_code: query.cityCode,
    colour: query.color,
    date_from: query.dateFrom,
    date_to: query.dateTo,
    reporter_id: query.reporterId,
    // 'published' unless asked: the server allows more only to coordinators
    // and to a member listing their own reports.
    publication: query.publication,
    sort: query.sort === 'oldest' ? 'oldest' : 'newest',
    page: query.page,
    // The pages that use `limit` want a short list, not a page of results.
    per_page: query.perPage ?? query.limit ?? 50,
  })

  const payload = await apiFetch(`/reports${search}`)

  return {
    reports: payload.data.map(fromApi),
    page: payload.meta.page,
    perPage: payload.meta.per_page,
    total: payload.meta.total,
    totalPages: payload.meta.total_pages,
  }
}

/**
 * The same list without the paging figures, for the callers that want "the
 * reports" and nothing else. Implemented on top of `getReportsPage` so there is
 * only ever one place that builds the query and maps the rows.
 */
export async function getReports(query = {}) {
  const { reports } = await getReportsPage(query)
  return reports
}

export async function getReportById(id) {
  try {
    const payload = await apiFetch(`/reports/${id}`)
    return fromApi(payload.data)
  } catch (error) {
    // Only a 404 means the report is not there. Everything else — the server
    // failing, the network dropping — is a different thing entirely, and
    // telling somebody whose pet is missing that their report "does not
    // exist" because the server is down is both wrong and alarming.
    if (error.status === 404) throw new NotFoundError(error.message)
    throw error
  }
}

/** Every report somebody filed, whatever its publication — their own list. */
export async function getReportsByUser(userId) {
  return getReports({ reporterId: userId, publication: 'all' })
}

/** The reports waiting for a Pet Coordinator, oldest first: the review queue. */
export async function getReportsForReview() {
  return getReports({ publication: 'pending_review', sort: 'oldest' })
}

/**
 * Move a report's publication (Correction 4): 'approve' or 'reject' (a Pet
 * Coordinator), 'resubmit' (its reporter, after a rejection), 'remove' (an
 * administrator). A rejection and a removal need a note; the server refuses
 * any move that is not allowed from where the report is.
 */
export async function updatePublication(id, action, note = null, contentVersion = null) {
  const payload = await apiFetch(`/reports/${id}/publication`, {
    method: 'PATCH',
    // The version on screen: if the reporter changed the report since, the
    // server refuses to approve it (409 stale_review) rather than approve
    // something the coordinator never saw.
    body: JSON.stringify({ action, note, content_version: contentVersion }),
  })
  return fromApi(payload.data)
}

/**
 * The most recent OPEN reports, for the homepage.
 *
 * Closed and returned cases are left out on purpose: a closed report is either
 * finished or was removed by an administrator, and neither belongs on a public
 * "recently reported" list where people are actively searching.
 */
export async function getRecentReports(limit = 6) {
  const open = [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH]
  const rows = await getReports()

  return rows.filter((report) => open.includes(report.status)).slice(0, limit)
}

/**
 * Create a report. The id, timestamps and opening status entry are generated
 * here for now; the real backend will generate them instead.
 */
export async function createReport(input, draftId = null) {
  const payload = await apiFetch('/reports', {
    method: 'POST',
    body: JSON.stringify({
      // A saved draft being submitted: the server deletes it with the filing.
      draft_id: draftId,
      report_type: input.reportType,
      species: input.species,
      breed: input.breed,
      // A found report has no pet name: the finder does not know it. The API
      // enforces the same rule, so this is convenience rather than control.
      pet_name: input.reportType === REPORT_TYPES.FOUND ? null : input.petName,
      size: input.size,
      sex: input.sex,
      primary_color: input.primaryColor,
      secondary_color: input.secondaryColor,
      distinct_features: input.distinctiveMarkings,
      description: input.description,
      has_collar: input.hasCollar,
      condition: input.condition,
      incident_date: input.incidentDate,
      incident_time: input.incidentTime,
      location_label: input.location?.label,
      // The place by PSGC code; the server writes the names from its list.
      area_code: input.location?.areaCode,
      city_code: input.location?.cityCode,
      lat: input.location?.lat,
      lng: input.location?.lng,
      allow_platform_contact: input.contactPreferences?.allowPlatformContact ?? true,
      show_email: input.contactPreferences?.showEmail ?? false,
    }),
  })

  return fromApi(payload.data)
}

/**
 * Attach photographs to a report that already exists.
 *
 * Separate from createReport() because the two send different things: the
 * report is JSON, the photographs are files. They also need the report's id,
 * which does not exist until the report has been created.
 *
 * Entries without a file are skipped — an edited report carries photographs it
 * already had, and those are on the server, not in the browser.
 */
export async function uploadReportPhotos(reportId, photos = []) {
  const pending = photos.filter((photo) => photo.file)
  if (pending.length === 0) return []

  const form = new FormData()
  for (const photo of pending) {
    form.append('photos[]', photo.file)
    // Sent in step with the files, so the server can pair them up.
    form.append('alt[]', photo.alt ?? '')
    // Where the pet is, if the photo step's detector found one: the photo
    // comparison crops to it. Empty when it did not run.
    form.append('pet_box[]', petBoxOf(photo.file) ?? '')
  }

  const payload = await apiFetch(`/reports/${reportId}/photos`, {
    method: 'POST',
    body: form,
  })

  return payload.data
}

/**
 * Save an edited report: every field the edit form shows, in the same shape
 * createReport() sends (minus report_type, which cannot change). It used to
 * send seven of them, and the rest of an edit was silently dropped.
 */
export async function updateReport(id, input) {
  const payload = await apiFetch(`/reports/${id}`, {
    method: 'PUT',
    body: JSON.stringify({
      species: input.species,
      breed: input.breed,
      pet_name: input.reportType === REPORT_TYPES.FOUND ? null : input.petName,
      size: input.size,
      sex: input.sex,
      primary_color: input.primaryColor,
      secondary_color: input.secondaryColor,
      distinct_features: input.distinctiveMarkings,
      description: input.description,
      has_collar: input.hasCollar,
      condition: input.condition,
      incident_date: input.incidentDate,
      incident_time: input.incidentTime,
      location_label: input.location?.label,
      // The place by PSGC code; the server writes the names from its list.
      area_code: input.location?.areaCode,
      city_code: input.location?.cityCode,
      lat: input.location?.lat,
      lng: input.location?.lng,
      allow_platform_contact: input.contactPreferences?.allowPlatformContact,
      show_email: input.contactPreferences?.showEmail,
      // Which pending revision the form was opened on (null: none), so a save
      // from a stale tab is refused instead of overwriting (V2 Phase 1).
      ...(input.revisionEditCount !== undefined
        ? { revision_id: input.revisionId ?? null, revision_edit_count: input.revisionEditCount }
        : {}),
    }),
  })

  return fromApi(payload.data)
}

/** Approve, reject (with a reason) or withdraw a published report's pending changes. */
export async function decideRevision(id, action, revision, note = null) {
  const payload = await apiFetch(`/reports/${id}/revision`, {
    method: 'PATCH',
    // The exact revision and edit that was on screen: if the owner changed it
    // since, the server refuses rather than deciding something unread.
    body: JSON.stringify({ action, revision_id: revision.revisionId, edit_count: revision.editCount, note }),
  })
  return fromApi(payload.data)
}

/** Pending changes to published reports, oldest first (coordinators, administrators). */
export async function getRevisionQueue() {
  const payload = await apiFetch('/reports/revisions')
  return payload.data.map((row) => ({
    revisionId: row.revision_id,
    revisionNumber: row.revision_number,
    reportId: row.report_id,
    reportType: row.report_type,
    petName: row.pet_name,
    species: row.species,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    changedFields: row.changed_fields ?? [],
    newPhotos: row.new_photos,
    openPairings: row.open_pairings,
  }))
}

/** Remove stored photos, choose the main one, rewrite descriptions. */
async function editReportPhotos(reportId, changes) {
  const payload = await apiFetch(`/reports/${reportId}/photos`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  })
  return payload.data
}

/**
 * Save the photo side of an edit, as the difference between the photos the
 * report had (`before`) and the ones the form now holds (`after`).
 *
 *   1. removals, description changes and a stored photo chosen as main
 *   2. new files, uploaded through the same endpoint as filing uses
 *   3. if the main photo is one of the new files, point at it now it has an id
 *
 * Removals go first so a slot freed by one can take a new file under the
 * five-photo limit. Each step says which part failed, so an owner is never
 * told everything saved when only the details did.
 */
export async function saveEditedPhotos(reportId, before, after) {
  const kept = after.filter((photo) => photo.imageId)
  const keptIds = new Set(kept.map((photo) => photo.imageId))
  const remove = before.filter((photo) => !keptIds.has(photo.imageId)).map((photo) => photo.imageId)

  const alt = {}
  for (const photo of kept) {
    const original = before.find((item) => item.imageId === photo.imageId)
    if ((original?.alt ?? '') !== (photo.alt ?? '')) alt[photo.imageId] = photo.alt ?? ''
  }

  const chosen = after.find((photo) => photo.isPrimary)
  const wasPrimary = before.find((photo) => photo.isPrimary)
  const primary =
    chosen?.imageId && chosen.imageId !== wasPrimary?.imageId ? chosen.imageId : null

  if (remove.length > 0 || Object.keys(alt).length > 0 || primary !== null) {
    try {
      await editReportPhotos(reportId, { remove, alt, primary })
    } catch (error) {
      throw new Error(t('reportForm.photosNotChanged', { message: errorText(error) }), { cause: error })
    }
  }

  const fresh = after.filter((photo) => photo.file)
  if (fresh.length === 0) return

  let stored
  try {
    stored = await uploadReportPhotos(reportId, fresh)
  } catch (error) {
    throw new Error(t('reportForm.photosNotUploaded', { message: errorText(error) }), { cause: error })
  }

  if (chosen?.file) {
    // The new rows are the ids the report did not have before, in upload order.
    const added = stored
      .filter((photo) => !keptIds.has(photo.image_id))
      .sort((a, b) => a.image_id - b.image_id)
    const target = added[fresh.indexOf(chosen)]
    if (target && !target.is_primary) {
      try {
        await editReportPhotos(reportId, { primary: target.image_id })
      } catch (error) {
        throw new Error(t('reportForm.mainNotChanged', { message: errorText(error) }), { cause: error })
      }
    }
  }
}

export async function updateReportStatus(id, status, context = {}) {
  const payload = await apiFetch(`/reports/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note: context.note ?? null }),
  })

  return fromApi(payload.data)
}

/**
 * Recent changes across the signed-in account's reports, newest first.
 *
 * The dashboard's activity feed used to be assembled in the browser from each
 * report's history. The list endpoint does not carry history — deliberately, so
 * a page of results stays small — so the feed came out empty. This asks the
 * server for exactly the feed instead.
 */
/**
 * The figures the staff and administrator dashboards report on.
 *
 * Counted by the database, not here. `getReports()` is paginated, so totalling
 * its rows in the browser would report on one page rather than on the table.
 *
 * Coordinators and administrators only; the API refuses anyone else.
 */
export async function getReportStats() {
  const payload = await apiFetch('/reports/stats')

  return {
    totals: payload.data.totals,
    monthly: payload.data.monthly,
    bySpecies: payload.data.by_species,
    // Every report by publication state; totals above count published only.
    publication: payload.data.publication,
  }
}

// ---------------------------------------------------------------- drafts
//
// An unfinished report, saved to MySQL (Correction 4). Kept in the API's
// report field names, so a draft opens in the same form a report does.

/** A form's values, as the draft endpoints take them. Nothing is required. */
function draftBody(values) {
  return {
    report_type: values.reportType,
    species: values.species,
    pet_name: values.reportType === 'found' ? null : values.petName,
    breed: values.breed,
    size: values.size,
    sex: values.sex,
    primary_color: values.primaryColor,
    secondary_color: values.secondaryColor,
    distinct_features: values.distinctiveMarkings,
    description: values.description,
    has_collar: values.hasCollar,
    condition: values.condition,
    incident_date: values.incidentDate,
    incident_time: values.incidentTime,
    location_label: values.locationLabel,
    area_code: values.areaCode,
    city_code: values.cityCode,
    lat: values.lat,
    lng: values.lng,
    allow_platform_contact: values.allowPlatformContact,
    show_email: values.showEmail,
  }
}

function draftFromApi(row) {
  return {
    id: row.draft_id,
    reportType: row.report_type,
    petName: row.pet_name ?? '',
    species: row.species ?? '',
    breed: row.breed ?? '',
    sex: row.sex ?? '',
    size: row.size ?? '',
    primaryColor: row.primary_color ?? '',
    secondaryColor: row.secondary_color ?? '',
    distinctiveMarkings: row.distinct_features ?? '',
    description: row.description ?? '',
    incidentDate: row.incident_date ?? '',
    incidentTime: row.incident_time ? row.incident_time.slice(0, 5) : '',
    condition: row.condition ?? '',
    hasCollar: row.has_collar ?? '',
    locationLabel: row.location_label ?? '',
    areaCode: row.area_code ?? '',
    province: row.area_name ?? '',
    cityCode: row.city_code ?? '',
    city: row.city_name ?? '',
    lat: row.lat,
    lng: row.lng,
    allowPlatformContact: row.allow_platform_contact,
    showEmail: row.show_email,
    updatedAt: row.updated_at,
  }
}

/** The signed-in account's drafts, most recently saved first. */
export async function getDrafts() {
  const payload = await apiFetch('/drafts')
  return payload.data.map(draftFromApi)
}

export async function getDraft(id) {
  try {
    const payload = await apiFetch(`/drafts/${id}`)
    return draftFromApi(payload.data)
  } catch (error) {
    if (error.status === 404) throw new NotFoundError(error.message)
    throw error
  }
}

/** Save the form as a draft: a new one, or over `id`. Returns the saved draft. */
export async function saveDraft(values, id = null) {
  const payload = await apiFetch(id ? `/drafts/${id}` : '/drafts', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(draftBody(values)),
  })
  return draftFromApi(payload.data)
}

export async function deleteDraft(id) {
  await apiFetch(`/drafts/${id}`, { method: 'DELETE' })
}

export async function getRecentActivity(limit = 6) {
  const payload = await apiFetch(`/reports/activity${queryString({ limit })}`)

  return payload.data.map((row) => ({
    id: row.log_id,
    reportId: row.report_id,
    reportLabel: row.report_label,
    reportType: row.report_type,
    previousStatus: row.previous_status,
    status: row.status,
    note: row.note ?? '',
    actorName: row.actor_name,
    createdAt: row.created_at,
  }))
}

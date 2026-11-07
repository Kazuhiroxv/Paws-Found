/**
 * AI assistance (V2 Phase 3). Every call goes to our own PHP API; the browser
 * never talks to an AI provider and never holds a key.
 *
 * Everything returned is a suggestion with its `basis` ('ai', 'pixels' or
 * 'rules'). Nothing here changes a report: the form applies what the person
 * accepts.
 */
import { apiFetch } from './api'

/** Suggested fields, photo-quality hints and duplicate warnings for one photo. */
export async function suggestFromPhoto(file) {
  const form = new FormData()
  form.append('photo', file)
  const payload = await apiFetch('/ai/photo', { method: 'POST', body: form })
  return payload.data
}

/** Suggested fields from a typed or spoken description (English, Filipino or Taglish). */
export async function draftFromText(text, reportType = null) {
  const payload = await apiFetch('/ai/draft', {
    method: 'POST',
    body: JSON.stringify({ text, report_type: reportType }),
  })
  return payload.data
}

/** What the person did with a suggestion: 'all', 'some' or 'none'. Best effort. */
export async function sendFeedback(requestId, accepted) {
  if (!requestId) return
  try {
    await apiFetch('/ai/feedback', { method: 'POST', body: JSON.stringify({ request_id: requestId, accepted }) })
  } catch {
    // Feedback is for evaluation only; losing it changes nothing for the person.
  }
}

/** Ask Paws Data: a question answered from the Reporting Center's numbers. */
export async function ask(question) {
  const payload = await apiFetch('/ai/ask', { method: 'POST', body: JSON.stringify({ question }) })
  return payload.data
}

/** Possible visual matches for a published report (owner, coordinators, administrators). */
export async function getVisualMatches(reportId) {
  const payload = await apiFetch(`/reports/${reportId}/visual-matches`)
  return payload.data
}

/** Review hints for a Pet Coordinator. */
export async function getTriage(reportId) {
  const payload = await apiFetch(`/reports/${reportId}/triage`)
  return payload.data
}

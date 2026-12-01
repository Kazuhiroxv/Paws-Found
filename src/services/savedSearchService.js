/**
 * Saved searches: "tell me about new reports like this" (V2, 1 Dec 2026;
 * api/saved_searches.php). Up to five per account; each is a few of
 * Explore's own filters, and a newly published report that fits one raises
 * a notification.
 */
import { apiFetch } from './api'

/** Explore's filter names to the API's. Only these can be saved. */
const FIELDS = { reportType: 'report_type', species: 'species', size: 'size', color: 'color', city: 'city' }

/** Whether Explore's current filters contain anything an alert can use. */
export function canSave(filters) {
  return Object.keys(FIELDS).some((key) => (filters[key] ?? '') !== '')
}

export async function list() {
  const payload = await apiFetch('/saved-searches')
  return payload.data
}

export async function save(filters) {
  const body = Object.fromEntries(Object.entries(FIELDS).filter(([key]) => filters[key]).map(([key, api]) => [api, filters[key]]))
  const payload = await apiFetch('/saved-searches', { method: 'POST', body: JSON.stringify({ filters: body }) })
  return payload.data
}

export async function remove(id) {
  await apiFetch(`/saved-searches/${id}`, { method: 'DELETE' })
}

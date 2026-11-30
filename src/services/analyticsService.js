/**
 * Reporting & Analytics Center data (V2 Phase 2). The numbers, their
 * definitions and the CSV all come from api/analytics.php; nothing is
 * computed here except the change against the previous period.
 */
import { apiFetch, apiUrl, queryString } from './api'

/** The ranges the API accepts. Custom needs `from` and `to` (YYYY-MM-DD). */
export const RANGES = ['today', '7d', '30d', 'month', 'year', 'custom']

/**
 * Report packs: one engine, different starting points. Each picks a range and
 * the section shown first; everything else is the same page.
 */
export const PACKS = {
  daily: { range: 'today', section: 'operations' },
  weekly: { range: '7d', section: 'operations' },
  monthly: { range: 'month', section: 'overview' },
  yearly: { range: 'year', section: 'recovery' },
  custom: { range: 'custom', section: 'overview' },
}

function rangeQuery({ range, from, to }) {
  return range === 'custom' ? { range, from, to } : { range }
}

export async function getSection(section, range) {
  const payload = await apiFetch(`/analytics/${section}${queryString(rangeQuery(range))}`)
  return payload.data
}

/** Reports by city with each city's boundary, for the map (cities under 3 reports left out). */
export async function getPlacesMap(range) {
  const payload = await apiFetch(`/analytics/places-map${queryString(rangeQuery(range))}`)
  return payload.data
}

/** The address of the CSV for a section and range; the browser downloads it with the session cookie. */
export function exportUrl(section, range) {
  return apiUrl(`analytics/export${queryString({ section, ...rangeQuery(range) })}`)
}

/** Change against the previous period, as a whole percentage; null when there is nothing to compare. */
export function changeFrom(metric) {
  if (!metric || metric.previous === undefined || metric.previous === null) return null
  if (metric.previous === 0) return metric.value === 0 ? 0 : null
  return Math.round((100 * (metric.value - metric.previous)) / metric.previous)
}

/**
 * Whether the API can reach its database right now (`GET /health`, public).
 * Admin Control Center (2026-11-18): shown as a status line, never edited.
 * A degraded service answers 503, which arrives here as a thrown error.
 */
export async function getHealth() {
  try {
    const payload = await apiFetch('/health')
    return { ok: payload.status === 'ok', database: payload.database ?? null }
  } catch {
    return { ok: false, database: null }
  }
}

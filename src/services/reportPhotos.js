/**
 * A report's photographs, from the API's shape to the components'.
 *
 * Kept apart from petService.js, and free of Vite-only imports, so the
 * contract tests can run the real mapping in plain Node.
 *
 * `alt` is never null here. The database stores a photograph without a
 * description as NULL, and the edit form calls `.trim()` on every
 * description: passing NULL through crashed the edit page for any report
 * with an undescribed photograph (V2 Phase 1, P1-01). Normalised once, at
 * the boundary, so no component has to remember.
 *
 * A private photograph (a report not yet published) has no public path; the
 * API sends the authorised address instead (`url`, relative to the API).
 *
 * @param {Object} row  A report as the API returns it.
 * @param {{ assetUrl: (name: string) => string|null, apiUrl: (path: string) => string }} urls
 */
export function photosFromApi(row, { assetUrl, apiUrl }) {
  if (row.photos) {
    return row.photos.map((photo) => ({
      id: `photo-${photo.image_id}`,
      // The server's id, so an edit can say which stored photo it means.
      imageId: photo.image_id,
      url: photo.url ? apiUrl(photo.url) : assetUrl(photo.path),
      alt: photo.alt ?? '',
      isPrimary: photo.is_primary,
    }))
  }

  // The list endpoint sends only the primary photo.
  if (row.primary_image || row.primary_image_url) {
    return [
      {
        id: `photo-${row.report_id}`,
        url: row.primary_image_url ? apiUrl(row.primary_image_url) : assetUrl(row.primary_image),
        alt: row.primary_image_alt ?? '',
        isPrimary: true,
      },
    ]
  }

  return []
}

/** A pending revision's new photographs: only ever private. */
export function revisionPhotosFromApi(photos, { apiUrl }) {
  return (photos ?? []).map((photo) => ({
    id: `new-${photo.revision_image_id}`,
    revisionImageId: photo.revision_image_id,
    url: apiUrl(photo.url),
    alt: photo.alt ?? '',
  }))
}

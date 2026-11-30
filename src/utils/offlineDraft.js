/**
 * A report kept on this device while there is no connection (V2, 1 Dec 2026).
 *
 * The report form, offline, offers "Keep on this device": the form's values,
 * photographs included (IndexedDB stores files as they are), are put here
 * under the signed-in account and the kind of report. Next time that person
 * opens the form online, it offers to continue or discard it. Nothing is sent
 * in the background: the person sends it themselves, as any report, and the
 * copy here is deleted once it is sent or discarded.
 *
 * One slot per account and kind (lost or found), so a second "keep" replaces
 * the first. Another account on the same browser never sees it. If the
 * browser has no IndexedDB (or a private window refuses it), every function
 * fails quietly and the form behaves as before.
 */
const DB = 'paws-offline'
const STORE = 'reports'

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('No IndexedDB'))
      return
    }
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run(mode, action) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request?.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

const key = (userId, reportType) => `${userId}:${reportType}`

/** Keep the form here. Photos keep their files; their preview addresses are made again on return. */
export function keepOffline(userId, reportType, values) {
  const photos = values.photos.map(({ url: _url, ...photo }) => photo)
  return run('readwrite', (store) => store.put({ values: { ...values, photos }, savedAt: new Date().toISOString() }, key(userId, reportType)))
}

/** The kept report for this account and kind, with fresh photo previews; null when there is none. */
export async function loadOffline(userId, reportType) {
  try {
    const kept = await run('readonly', (store) => store.get(key(userId, reportType)))
    if (!kept) return null
    const photos = kept.values.photos.map((photo) => ({ ...photo, url: photo.file ? URL.createObjectURL(photo.file) : null }))
    return { savedAt: kept.savedAt, values: { ...kept.values, photos } }
  } catch {
    return null
  }
}

export async function discardOffline(userId, reportType) {
  try {
    await run('readwrite', (store) => store.delete(key(userId, reportType)))
  } catch {
    // Nothing kept, or no storage: nothing to remove.
  }
}

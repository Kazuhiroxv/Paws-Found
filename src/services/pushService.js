/**
 * Web Push in the browser (V2, D14): "Alerts on this device".
 *
 * The server's public VAPID key comes from /api/config. The browser's push
 * subscription stays in the browser; only its endpoint address is sent to
 * /api/push/subscribe. Pushes carry no content: public/sw.js fetches the
 * newest unread notification itself.
 *
 * In production public/sw.js is already registered (src/pwa.js). In
 * development it is registered here, on demand, as sw.js?push-only, so it
 * handles pushes but caches nothing.
 */
import { apiFetch } from './api'

/** Whether this browser can do Web Push at all (an iPhone only from the Home Screen). */
export function isSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function registration() {
  const base = import.meta.env.BASE_URL
  if (!import.meta.env.PROD) {
    const existing = await navigator.serviceWorker.getRegistration(base)
    if (!existing) await navigator.serviceWorker.register(`${base}sw.js?push-only`, { scope: base })
  }
  return navigator.serviceWorker.ready
}

/** 'unsupported' | 'blocked' | 'on' | 'off' for this browser. */
export async function getState() {
  if (!isSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  const subscription = await existing?.pushManager.getSubscription()
  return subscription ? 'on' : 'off'
}

const keyBytes = (base64url) => {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

/**
 * Ask the browser's permission, subscribe, and tell the server.
 * @returns {Promise<'on'|'blocked'|'off'>} 'off' when the person dismissed the prompt.
 */
export async function turnOn(publicKey) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = await registration()
  let subscription = await reg.pushManager.getSubscription()
  // Subscribed with an older server key: start again with this one.
  const current = subscription?.options?.applicationServerKey
  if (subscription && current && new Uint8Array(current).join() !== keyBytes(publicKey).join()) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
  await apiFetch('/push/subscribe', { method: 'POST', body: JSON.stringify({ endpoint: subscription.endpoint }) })
  return 'on'
}

/** Stop alerts in this browser, on the server first so nothing is sent meanwhile. */
export async function turnOff() {
  const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  const subscription = await existing?.pushManager.getSubscription()
  if (subscription) {
    await apiFetch('/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => {})
    await subscription.unsubscribe()
  }
  return 'off'
}

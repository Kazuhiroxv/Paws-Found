/**
 * Text messages (V2, D16; api/sms.php). Simulated until a provider is paid
 * for: nothing leaves the server, and each text is stored for the person.
 */
import { apiFetch } from './api'

/** Whether texts are on, the number's last four digits and the last ten texts. */
export async function get() {
  const payload = await apiFetch('/sms')
  return payload.data
}

export async function setEnabled(enabled) {
  const payload = await apiFetch('/sms', { method: 'PATCH', body: JSON.stringify({ enabled }) })
  return payload.data
}

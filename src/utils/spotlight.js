/**
 * Pointer-move handler for the `spotlight` effect (index.css "Showcase"): a
 * warm glow that follows the mouse across a tile. Writes --mx/--my only; the
 * glow itself is CSS, so nothing re-renders.
 */
export function followSpotlight(event) {
  const box = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--mx', `${event.clientX - box.left}px`)
  event.currentTarget.style.setProperty('--my', `${event.clientY - box.top}px`)
}

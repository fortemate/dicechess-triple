import { icon } from './art.ts'

export function setupFullscreen(button: HTMLButtonElement) {
  const doc = button.ownerDocument
  // Embedded players (including itch.io) use the host's fullscreen control.
  button.hidden = !doc.fullscreenEnabled || doc.defaultView?.top !== doc.defaultView
  if (button.hidden) return

  function sync() {
    const active = Boolean(doc.fullscreenElement)
    button.title = active ? 'Exit fullscreen' : 'Enter fullscreen'
    button.setAttribute('aria-label', button.title)
    button.innerHTML = icon(active ? 'collapse' : 'expand')
  }

  sync()
  doc.addEventListener('fullscreenchange', sync)
  button.onclick = async () => {
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen()
      else await doc.documentElement.requestFullscreen()
    } catch {
      sync()
      button.title = 'Use your browser’s fullscreen control'
    }
  }
}

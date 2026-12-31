import { standalone } from './online.ts'
import { $ } from './view.ts'

type InstallPrompt = Event & { prompt(): Promise<unknown> }

function watchOfflineStatus(registration: ServiceWorkerRegistration, status: HTMLElement) {
  function update() {
    // A previous worker may retire while its replacement activates.
    const { active, waiting, installing } = registration
    const workers = [active, waiting, installing]
    for (const worker of workers) worker?.addEventListener('statechange', update, { once: true })
    if (active?.state === 'activated') {
      status.textContent = waiting
        ? 'Ready offline. Close all game windows to update.'
        : 'Ready to play offline.'
    } else if (workers.every((worker) => !worker || worker.state === 'redundant')) {
      status.textContent = 'Reopen online to prepare offline play.'
    } else {
      status.textContent = 'Preparing offline play…'
    }
  }
  registration.addEventListener('updatefound', update)
  update()
}

async function prepareOffline() {
  const status = $('offline-status')
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      updateViaCache: 'none',
    })
    watchOfflineStatus(registration, status)
  } catch {
    status.textContent = 'Offline setup unavailable. You can still play online.'
  }
}

export function setupInstall() {
  if (standalone || window.top !== window || !document.querySelector('link[rel=manifest]')) return
  const install = $('install-app')
  let prompt: InstallPrompt | undefined
  let installed =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true

  function refresh() {
    $('install-title').textContent = installed ? 'Offline play' : 'Install & play offline'
    $('install-steps').hidden = installed || !!prompt
    install.hidden = installed || !prompt
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event as InstallPrompt
    refresh()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    prompt = undefined
    refresh()
  })
  install.onclick = async () => {
    const request = prompt
    prompt = undefined
    refresh()
    await request?.prompt().catch(() => refresh())
  }

  refresh()
  $('installation').hidden = false
  void prepareOffline()
}

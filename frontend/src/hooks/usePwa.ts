import { useEffect, useRef, useState } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type PwaState = {
  online: boolean
  offlineStatus: 'unavailable' | 'preparing' | 'ready' | 'failed'
  installed: boolean
  canInstall: boolean
  install: () => Promise<void>
  installMessage: string
}

function standalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function usePwa(): PwaState {
  const [online, setOnline] = useState(navigator.onLine)
  const [installed, setInstalled] = useState(standalone)
  const [canInstall, setCanInstall] = useState(false)
  const [installMessage, setInstallMessage] = useState('')
  const workerSupported = import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator
  const [offlineStatus, setOfflineStatus] = useState<PwaState['offlineStatus']>(workerSupported ? 'preparing' : 'unavailable')
  const deferred = useRef<InstallPrompt | null>(null)

  useEffect(() => {
    const connectionChanged = () => setOnline(navigator.onLine)
    const displayMode = window.matchMedia('(display-mode: standalone)')
    const modeChanged = () => setInstalled(standalone())
    const promptReceived = (event: Event) => {
      event.preventDefault()
      deferred.current = event as InstallPrompt
      setCanInstall(true)
      setInstallMessage('')
    }
    const installedEvent = () => {
      deferred.current = null
      setCanInstall(false)
      setInstalled(true)
      setInstallMessage('GitScope was installed.')
    }
    window.addEventListener('online', connectionChanged)
    window.addEventListener('offline', connectionChanged)
    displayMode.addEventListener('change', modeChanged)
    window.addEventListener('beforeinstallprompt', promptReceived)
    window.addEventListener('appinstalled', installedEvent)
    let active = true
    // Never register a worker against the Vite development server.
    if (workerSupported) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        .then(async registration => {
          const worker = registration.installing ?? registration.waiting ?? registration.active
          if (worker?.state === 'redundant') throw new Error('Service worker installation failed')
          if (worker && worker.state !== 'activated') {
            await new Promise<void>((resolve, reject) => {
              const changed = () => {
                if (worker.state === 'activated' || worker.state === 'installed') {
                  worker.removeEventListener('statechange', changed)
                  resolve()
                } else if (worker.state === 'redundant') {
                  worker.removeEventListener('statechange', changed)
                  reject(new Error('Service worker installation failed'))
                }
              }
              worker.addEventListener('statechange', changed)
              changed()
            })
          }
          await navigator.serviceWorker.ready
          if (active) setOfflineStatus('ready')
        })
        .catch(() => { if (active) setOfflineStatus('failed') })
    }
    return () => {
      active = false
      window.removeEventListener('online', connectionChanged)
      window.removeEventListener('offline', connectionChanged)
      displayMode.removeEventListener('change', modeChanged)
      window.removeEventListener('beforeinstallprompt', promptReceived)
      window.removeEventListener('appinstalled', installedEvent)
    }
  }, [workerSupported])

  async function install() {
    const prompt = deferred.current
    if (!prompt) return
    deferred.current = null
    setCanInstall(false)
    try {
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      setInstallMessage(outcome === 'accepted' ? 'Installation accepted.' : 'Installation dismissed. You can use the browser menu.')
    } catch {
      setInstallMessage('Installation is unavailable. Try the browser menu instead.')
    }
  }

  return { online, offlineStatus, installed, canInstall, install, installMessage }
}

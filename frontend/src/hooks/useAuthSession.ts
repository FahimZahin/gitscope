import { useEffect, useState } from 'react'

export interface AuthSession {
  configured: boolean
  authenticated: boolean
  databaseEnabled: boolean
  mode: 'oauth' | 'local' | 'anonymous'
  username: string | null
  name: string | null
  avatarUrl: string | null
  csrfToken: string | null
}

export function useAuthSession() {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice] = useState(() => {
    const result = new URLSearchParams(window.location.search).get('auth')
    return result === 'success' ? 'Signed in with GitHub.'
      : result === 'failed' ? 'GitHub sign-in failed or was cancelled. Please try again.'
      : result === 'database-unavailable' ? 'Database sign-in failed. Check PostgreSQL and try again.'
      : result === 'unconfigured' ? 'GitHub OAuth is not configured on the backend.' : ''
  })

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('auth')) {
      if (url.searchParams.get('auth') === 'success' && typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('gitscope-auth')
        channel.postMessage('signed-in')
        channel.close()
      }
      url.searchParams.delete('auth')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
    const controller = new AbortController()
    let previous: AuthSession | null = null
    let sequence = 0
    async function refresh() {
      const id = ++sequence
      try {
        const response = await fetch('/api/auth/session', {
          signal: controller.signal, cache: 'no-store', credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        })
        if (!response.ok) throw new Error('Session unavailable')
        const data: AuthSession = await response.json()
        if (typeof data.configured !== 'boolean' || typeof data.authenticated !== 'boolean' || typeof data.databaseEnabled !== 'boolean'
          || !['oauth', 'local', 'anonymous'].includes(data.mode)
          || (data.authenticated && (!data.username || !data.csrfToken))) {
          throw new Error('Invalid session')
        }
        if (controller.signal.aborted || id !== sequence) return
        // A different login or logout in another tab must discard old analytics.
        if (previous && (previous.mode !== data.mode || previous.csrfToken !== data.csrfToken || previous.databaseEnabled !== data.databaseEnabled)) {
          window.location.replace('/')
          return
        }
        previous = data
        setSession(data)
        setError('')
      } catch {
        if (!controller.signal.aborted && id === sequence) {
          setError('Unable to check the GitHub session. Make sure the backend is running.')
        }
      }
    }
    void refresh()
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('gitscope-auth')
    if (channel) channel.onmessage = () => window.location.replace('/')
    window.addEventListener('focus', refresh)
    // A page restored from the back/forward cache may contain old authenticated analytics.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      controller.abort()
      channel?.close()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  async function logout() {
    if (!session?.csrfToken || busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'X-GitScope-CSRF': session.csrfToken },
      })
      if (!response.ok) throw new Error('Logout failed')
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('gitscope-auth')
        channel.postMessage('signed-out')
        channel.close()
      }
      window.location.replace('/')
    } catch {
      setError('Could not sign out. Recheck the session or try again.')
      setBusy(false)
    }
  }

  return { session, error, notice, busy, logout }
}

export type AuthState = ReturnType<typeof useAuthSession>

import { useEffect, useRef, useState } from 'react'
import type { AuthSession } from './useAuthSession'
import { requestAccountBookmarks } from '../services/accountBookmarks'
import type { DeveloperProfile } from '../types/github'
import {
  SAVED_PROFILES_KEY, isProfileSaved, parseSavedProfiles, readSavedProfiles,
  removeSavedProfile, toggleSavedProfile, writeSavedProfiles, type SavedProfile,
} from '../utils/savedProfiles'

function getStorage(): Storage | null {
  try { return window.localStorage } catch { return null }
}

function useLocalSavedProfiles() {
  const [state, setState] = useState(() => readSavedProfiles(getStorage()))
  const current = useRef(state.profiles)

  useEffect(() => {
    function sync(event: StorageEvent) {
      const storage = getStorage()
      if (!storage || event.storageArea !== storage || (event.key !== SAVED_PROFILES_KEY && event.key !== null)) return
      const next = parseSavedProfiles(event.key === null ? null : event.newValue)
      current.current = next.profiles
      setState(next)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function persist(profiles: SavedProfile[]) {
    current.current = profiles
    const saved = writeSavedProfiles(getStorage(), profiles)
    setState({ profiles, warning: saved ? null : 'Browser storage could not be updated. Changes will only last for this session.' })
  }

  function toggle(profile: DeveloperProfile) {
    const result = toggleSavedProfile(current.current, profile)
    if (result.error) {
      setState({ profiles: current.current, warning: result.error })
      return
    }
    persist(result.profiles)
  }

  function remove(username: string) {
    persist(removeSavedProfile(current.current, username))
  }

  return {
    profiles: state.profiles,
    warning: state.warning,
    isSaved: (username: string) => isProfileSaved(state.profiles, username),
    toggle, remove,
  }
}

type RemoteState = { key: string; profiles: SavedProfile[]; warning: string | null; loaded: boolean }

export function useSavedProfiles(session: AuthSession | null) {
  const local = useLocalSavedProfiles()
  const key = session?.authenticated && session.databaseEnabled ? session.csrfToken ?? '' : ''
  const [remote, setRemote] = useState<RemoteState | null>(null)
  const [reload, setReload] = useState(0)
  const busy = useRef(false)
  const [savingKey, setSavingKey] = useState("")
  const lifetime = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    busy.current = false
    if (!key) return
    requestAccountBookmarks(key, 'GET', undefined, undefined, controller.signal)
      .then((profiles) => {
        if (!controller.signal.aborted) setRemote({ key, profiles, loaded: true, warning: null })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setRemote({
          key, profiles: [], loaded: false, warning: error instanceof Error ? error.message : 'Unable to load account bookmarks.',
        })
      })
    return () => controller.abort()
  }, [key, reload])

  const account = remote?.key === key ? remote : null
  const ready = key ? account?.loaded === true && savingKey !== key : !!session

  async function mutate(method: 'PUT' | 'DELETE', username: string, profile?: DeveloperProfile) {
    if (!key || !account?.loaded || busy.current || !ready) return
    busy.current = true
    const controller = lifetime.current
    if (!controller || controller.signal.aborted) { busy.current = false; return }
    setSavingKey(key)
    try {
      const profiles = await requestAccountBookmarks(key, method, username, profile, controller.signal)
      if (!controller.signal.aborted) setRemote({ key, profiles, loaded: true, warning: null })
    } catch (error: unknown) {
      if (!controller.signal.aborted) setRemote({ ...account,
        warning: error instanceof Error ? error.message : 'Unable to synchronize account bookmarks.' })
    } finally {
      if (!controller.signal.aborted) {
        busy.current = false
        setSavingKey("")
      }
    }
  }

  if (!session) return {
    profiles: [] as SavedProfile[], warning: null, ready: false, loading: true,
    storageLabel: 'Checking account…', accountMode: false, refresh: () => {},
    isSaved: () => false, toggle: () => {}, remove: () => {},
  }

  if (!key) return { ...local, ready: true, loading: false, storageLabel: 'stored in this browser',
    accountMode: false, refresh: () => {} }

  return {
    profiles: account?.profiles ?? [], warning: account?.warning ?? null,
    ready, loading: !account, accountMode: true, storageLabel: 'synchronized with your GitHub account',
    refresh: () => {
      if (busy.current) return
      setRemote(null)
      setReload((value) => value + 1)
    },
    isSaved: (username: string) => isProfileSaved(account?.profiles ?? [], username),
    toggle: (profile: DeveloperProfile) => void mutate(isProfileSaved(account?.profiles ?? [], profile.username) ? 'DELETE' : 'PUT',
      profile.username, profile),
    remove: (username: string) => void mutate('DELETE', username),
  }
}

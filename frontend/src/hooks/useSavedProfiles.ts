import { useEffect, useRef, useState } from 'react'
import type { DeveloperProfile } from '../types/github'
import {
  SAVED_PROFILES_KEY, isProfileSaved, parseSavedProfiles, readSavedProfiles,
  removeSavedProfile, toggleSavedProfile, writeSavedProfiles, type SavedProfile,
} from '../utils/savedProfiles'

function getStorage(): Storage | null {
  try { return window.localStorage } catch { return null }
}

export function useSavedProfiles() {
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

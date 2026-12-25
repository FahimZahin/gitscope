import type { DeveloperProfile } from '../types/github'
import { isValidUsername } from './githubUsername.ts'

export const SAVED_PROFILES_KEY = 'gitscope-saved-profiles-v1'
export const SAVED_PROFILES_LIMIT = 100

export interface SavedProfile {
  username: string
  name: string
  avatarUrl: string | null
  savedAt: string
}

export type SavedProfileSort = 'recent' | 'name' | 'username'
type BookmarkProfile = Pick<DeveloperProfile, 'username' | 'name' | 'avatarUrl'>
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>

export function profileKey(username: string) {
  return username.trim().toLowerCase()
}

function safeAvatar(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && /^avatars\d*\.githubusercontent\.com$/.test(url.hostname) ? url.href : null
  } catch {
    return null
  }
}

function displayName(value: unknown, username: string) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : username
}

export function createSavedProfile(profile: BookmarkProfile, now = new Date()): SavedProfile | null {
  const username = profile.username.trim()
  if (!isValidUsername(username)) return null
  return { username, name: displayName(profile.name, username), avatarUrl: safeAvatar(profile.avatarUrl), savedAt: now.toISOString() }
}

export function parseSavedProfiles(raw: string | null): { profiles: SavedProfile[]; warning: string | null } {
  if (raw === null) return { profiles: [], warning: null }
  try {
    const items: unknown = JSON.parse(raw)
    if (!Array.isArray(items)) throw new Error('Invalid saved profile list')
    const unique = new Map<string, SavedProfile>()
    for (const item of items) {
      if (!item || typeof item.username !== 'string' || !isValidUsername(item.username)
        || typeof item.savedAt !== 'string' || !Number.isFinite(Date.parse(item.savedAt))) continue
      const key = profileKey(item.username)
      const profile = { username: item.username, name: displayName(item.name, item.username),
        avatarUrl: safeAvatar(item.avatarUrl), savedAt: new Date(item.savedAt).toISOString() }
      const existing = unique.get(key)
      if (!existing || profile.savedAt > existing.savedAt) unique.set(key, profile)
    }
    const profiles = [...unique.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).slice(0, SAVED_PROFILES_LIMIT)
    return { profiles, warning: profiles.length === items.length ? null : 'Some invalid, duplicate or excess saved entries were skipped.' }
  } catch {
    return { profiles: [], warning: 'Saved profiles could not be read. A new bookmark will create a fresh list.' }
  }
}

export function readSavedProfiles(storage: StoragePort | null) {
  try {
    if (storage === null) throw new Error('Storage unavailable')
    return parseSavedProfiles(storage.getItem(SAVED_PROFILES_KEY))
  } catch {
    return { profiles: [], warning: 'Browser storage is unavailable. Bookmarks will only last for this session.' }
  }
}

export function writeSavedProfiles(storage: StoragePort | null, profiles: SavedProfile[]): boolean {
  try {
    if (storage === null) return false
    storage.setItem(SAVED_PROFILES_KEY, JSON.stringify(profiles))
    return true
  } catch {
    return false
  }
}

export function isProfileSaved(profiles: SavedProfile[], username: string) {
  return profiles.some((profile) => profileKey(profile.username) === profileKey(username))
}

export function removeSavedProfile(profiles: SavedProfile[], username: string) {
  return profiles.filter((profile) => profileKey(profile.username) !== profileKey(username))
}

export function toggleSavedProfile(profiles: SavedProfile[], profile: BookmarkProfile, now = new Date()) {
  if (isProfileSaved(profiles, profile.username)) {
    return { profiles: removeSavedProfile(profiles, profile.username), error: null }
  }
  const saved = createSavedProfile(profile, now)
  if (!saved) return { profiles, error: 'Invalid profile username.' }
  if (profiles.length >= SAVED_PROFILES_LIMIT) return { profiles, error: 'You can save up to 100 profiles. Remove one before adding another.' }
  return { profiles: [saved, ...profiles], error: null }
}

export function filterSavedProfiles(profiles: SavedProfile[], query: string, sort: SavedProfileSort) {
  const term = query.trim().toLowerCase()
  return profiles.filter((profile) => profile.username.toLowerCase().includes(term) || profile.name.toLowerCase().includes(term))
    .sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name) || a.username.localeCompare(b.username)
      if (sort === 'username') return a.username.localeCompare(b.username)
      return b.savedAt.localeCompare(a.savedAt) || a.username.localeCompare(b.username)
    })
}

export function resolveSavedSelection(profiles: SavedProfile[], selection: string[]): SavedProfile[] {
  const byKey = new Map(profiles.map((profile) => [profileKey(profile.username), profile]))
  return [...new Set(selection.map(profileKey))].flatMap((key) => {
    const value = byKey.get(key)
    return value ? [value] : []
  }).slice(0, 2)
}

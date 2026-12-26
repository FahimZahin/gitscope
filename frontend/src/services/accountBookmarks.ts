import type { DeveloperProfile } from '../types/github'
import { createSavedProfile, parseSavedProfiles, type SavedProfile } from '../utils/savedProfiles.ts'
import { isValidUsername } from '../utils/githubUsername.ts'

export async function requestAccountBookmarks(
  csrf: string, method: 'GET' | 'PUT' | 'DELETE', username?: string,
  profile?: DeveloperProfile, signal?: AbortSignal,
): Promise<SavedProfile[]> {
  if (method !== 'GET' && (!username || !isValidUsername(username))) throw new Error('Invalid profile username.')
  const headers: Record<string, string> = { Accept: 'application/json', 'X-GitScope-CSRF': csrf }
  let body: string | undefined
  if (method === 'PUT') {
    const snapshot = profile && createSavedProfile(profile)
    if (!snapshot) throw new Error('Invalid profile snapshot.')
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify({ name: snapshot.name, avatarUrl: snapshot.avatarUrl })
  }
  const path = method === 'GET' ? '/api/saved-profiles' : '/api/saved-profiles/' + encodeURIComponent(username!)
  const response = await fetch(path, { method, headers, credentials: 'same-origin', cache: 'no-store', body, signal })
  if (!response.ok) {
    let message = 'Unable to synchronize account bookmarks. Retry when the backend is available.'
    if (response.status === 401 || response.status === 403) message = 'Your session changed. Refresh the page or sign in again.'
    else if (response.status === 409) message = 'You can save up to 100 profiles. Remove one before adding another.'
    else if (response.status === 503) message = 'PostgreSQL is unavailable. Check the database and retry.'
    throw new Error(message)
  }
  const data: unknown = await response.json()
  if (!Array.isArray(data)) throw new Error('Invalid account bookmark response.')
  const result = parseSavedProfiles(JSON.stringify(data))
  if (result.warning) throw new Error('Invalid account bookmark response.')
  return result.profiles
}

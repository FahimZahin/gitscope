import { isValidUsername } from '../utils/githubUsername.ts'
import { isHistoryView, type HistoryView } from '../utils/analyticsHistory.ts'

export async function requestHistory(csrf: string, username: string, method: 'GET' | 'POST' | 'DELETE', signal?: AbortSignal): Promise<HistoryView> {
  if (!isValidUsername(username)) throw new Error('Enter a valid GitHub username.')
  const response = await fetch('/api/analytics-history/' + encodeURIComponent(username), {
    method, credentials: 'same-origin', cache: 'no-store', signal,
    headers: { Accept: 'application/json', 'X-GitScope-CSRF': csrf },
  })
  if (!response.ok) {
    let message = 'Unable to access analytics history. Please retry.'
    try {
      const body = await response.json()
      if (typeof body?.message === 'string') message = body.message
    } catch { /* Preserve a safe generic error for non-JSON responses. */ }
    throw new Error(message)
  }
  const data: unknown = await response.json()
  if (!isHistoryView(data, username)) throw new Error('Invalid analytics history response.')
  return data
}

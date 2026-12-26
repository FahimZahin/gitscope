import { isValidUsername } from './githubUsername.ts'

export interface AnalyticsSnapshot {
  username: string
  day: string
  capturedAt: string
  followers: number
  following: number
  publicRepos: number
  publicGists: number
  totalStars: number | null
  totalForks: number | null
}

export interface HistoryView {
  trackedUsers: string[]
  snapshots: AnalyticsSnapshot[]
}

export const historyMetrics = [
  { key: 'followers', label: 'Followers' },
  { key: 'following', label: 'Following' },
  { key: 'publicRepos', label: 'Public repositories' },
  { key: 'publicGists', label: 'Public gists' },
  { key: 'totalStars', label: 'Received stars' },
  { key: 'totalForks', label: 'Received forks' },
] as const
export type HistoryMetric = (typeof historyMetrics)[number]['key']

const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function isHistoryView(value: unknown, username: string): value is HistoryView {
  if (!value || typeof value !== 'object') return false
  const data = value as HistoryView
  if (!Array.isArray(data.trackedUsers) || data.trackedUsers.length > 20
    || !data.trackedUsers.every((name) => typeof name === 'string' && isValidUsername(name))
    || new Set(data.trackedUsers.map((name) => name.toLowerCase())).size !== data.trackedUsers.length
    || !Array.isArray(data.snapshots) || data.snapshots.length > 365) return false
  let previous = ''
  for (const row of data.snapshots) {
    if (!row || typeof row.username !== 'string' || !isValidUsername(row.username)
      || row.username.toLowerCase() !== username.toLowerCase()
      || typeof row.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.day)
      || typeof row.capturedAt !== 'string' || !Number.isFinite(Date.parse(row.capturedAt))
      || new Date(row.capturedAt).toISOString().slice(0, 10) !== row.day || row.day <= previous
      || !count(row.followers) || !count(row.following) || !count(row.publicRepos) || !count(row.publicGists)
      || (row.totalStars !== null && !count(row.totalStars)) || (row.totalForks !== null && !count(row.totalForks))
      || (row.totalStars === null) !== (row.totalForks === null)) return false
    previous = row.day
  }
  return data.snapshots.length === 0 || data.trackedUsers.some((name) => name.toLowerCase() === username.toLowerCase())
}

export function filterHistory(rows: AnalyticsSnapshot[], days: number | null, now = new Date()) {
  if (days === null) return rows
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const start = end - (days - 1) * 86_400_000
  return rows.filter((row) => {
    const date = Date.parse(row.day + 'T00:00:00Z')
    return date >= start && date <= end
  })
}

export function historyChange(rows: AnalyticsSnapshot[], metric: HistoryMetric): number | null {
  if (rows.length < 2) return null
  const first = rows[0][metric]
  const last = rows[rows.length - 1][metric]
  return first === null || last === null ? null : last - first
}

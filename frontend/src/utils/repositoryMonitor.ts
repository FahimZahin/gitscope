import { isValidUsername } from './githubUsername.ts'

export interface RepositoryWatch {
  id: number
  username: string
  repositoryId: number
  name: string
  stars: number
  forks: number
  openItems: number | null
  pushedAt: string | null
  archived: boolean
  checkedAt: string
  automatic?: boolean
  lastAutomaticAttemptAt?: string | null
}
export interface RepositoryAlert {
  id: number
  watchId: number
  username: string
  repositoryName: string
  message: string
  observedAt: string
  read: boolean
}
export interface MonitorView { watches: RepositoryWatch[]; alerts: RepositoryAlert[]; automationAvailable?: boolean; emailAvailable?: boolean }

const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object'
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const positive = (v: unknown): v is number => count(v) && v > 0
const username = (v: unknown): v is string => typeof v === 'string' && isValidUsername(v)
const name = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(v) && v !== '.' && v !== '..'
const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v))
export function isMonitorView(v: unknown): v is MonitorView {
  if (!object(v) || !Array.isArray(v.watches) || v.watches.length > 20 || !Array.isArray(v.alerts) || v.alerts.length > 200) return false
  if ((v.automationAvailable !== undefined && typeof v.automationAvailable !== 'boolean')
      || (v.emailAvailable !== undefined && typeof v.emailAvailable !== 'boolean')
      || (v.emailAvailable === true && v.automationAvailable !== true)) return false
  const watches = new Map<number, string>()
  const keys = new Set<string>()
  for (const row of v.watches) {
    if (!object(row) || !positive(row.id) || watches.has(row.id) || !username(row.username) || !positive(row.repositoryId)
      || !name(row.name) || !count(row.stars) || !count(row.forks) || !(row.openItems === null || count(row.openItems))
      || !(row.pushedAt === null || date(row.pushedAt)) || typeof row.archived !== 'boolean' || !date(row.checkedAt)
      || (row.automatic !== undefined && typeof row.automatic !== 'boolean')
      || !(row.lastAutomaticAttemptAt === undefined || row.lastAutomaticAttemptAt === null || date(row.lastAutomaticAttemptAt))) return false
    const key = row.username.toLowerCase() + ':' + row.repositoryId
    if (keys.has(key)) return false
    keys.add(key); watches.set(row.id, row.username + '/' + row.name)
  }
  const alerts = new Set<number>()
  for (const row of v.alerts) {
    if (!object(row) || !positive(row.id) || alerts.has(row.id) || !positive(row.watchId)
      || !username(row.username) || !name(row.repositoryName) || watches.get(row.watchId) !== row.username + '/' + row.repositoryName
      || typeof row.message !== 'string' || !row.message.trim() || row.message.length > 600
      || !date(row.observedAt) || typeof row.read !== 'boolean') return false
    alerts.add(row.id)
  }
  return true
}
export function filterAlerts(alerts: RepositoryAlert[], unreadOnly: boolean) {
  return alerts.filter(alert => !unreadOnly || !alert.read).sort((a,b) => Date.parse(b.observedAt) - Date.parse(a.observedAt) || b.id - a.id)
}

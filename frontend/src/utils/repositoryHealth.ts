import type { DeveloperRepository } from '../types/github'

export type HealthStatus = 'Recent' | 'Aging' | 'Inactive' | 'Archived' | 'Unknown'
export const healthStatuses: HealthStatus[] = ['Recent', 'Aging', 'Inactive', 'Archived', 'Unknown']
export type HealthSort = 'attention' | 'score' | 'backlog' | 'name'

const DAY = 86_400_000

function ageDays(value: string | null | undefined, now: Date): number | null {
  if (typeof value !== 'string' || !value) return null
  const elapsed = now.getTime() - Date.parse(value)
  return Number.isFinite(elapsed) && elapsed >= 0 ? Math.floor(elapsed / DAY) : null
}

export function analyzeRepositoryHealth(repository: DeveloperRepository, now: Date) {
  const pushAge = ageDays(repository.pushedAt, now)
  const age = ageDays(repository.createdAt, now)
  const updatedAge = ageDays(repository.updatedAt, now)
  const openItems = typeof repository.openItems === 'number' && Number.isSafeInteger(repository.openItems) && repository.openItems >= 0
    ? repository.openItems : null
  const status: HealthStatus = repository.archived ? 'Archived' : pushAge === null ? 'Unknown' : pushAge < 30 ? 'Recent' : pushAge < 90 ? 'Aging' : 'Inactive'
  const described = Boolean(repository.description?.trim())
  // This is a transparent metadata signal, not an assessment of code quality.
  const freshness = pushAge === null ? null : pushAge < 30 ? 80 : pushAge < 90 ? 55 : pushAge < 180 ? 30 : 10
  const score = repository.archived || freshness === null ? null : freshness + (described ? 20 : 0)
  const recommendations: string[] = []
  if (repository.archived) recommendations.push('Archived intentionally? No maintenance score assigned.')
  else {
    if (status === 'Unknown') recommendations.push('Push date unavailable; check activity on GitHub.')
    if (status === 'Inactive') recommendations.push('Review maintenance needs or archive if finished.')
    if (status === 'Aging') recommendations.push('Review whether an update is needed.')
    if (!described) recommendations.push('Add a concise project description.')
    if (openItems !== null && openItems > 0) recommendations.push('Review open issues and pull requests.')
    if (recommendations.length === 0) recommendations.push('No action suggested by these metadata signals.')
  }
  return { repository, status, score, freshness, described, pushAge, updatedAge, age, openItems, recommendations }
}

export type RepositoryHealth = ReturnType<typeof analyzeRepositoryHealth>

export function summarizeHealth(rows: RepositoryHealth[]) {
  const counts = Object.fromEntries(healthStatuses.map(status => [status, 0])) as Record<HealthStatus, number>
  let scores = 0, scored = 0, openItems = 0, knownBacklogs = 0
  for (const row of rows) {
    counts[row.status]++
    if (row.score !== null) { scored++; scores += row.score }
    if (row.openItems !== null) { knownBacklogs++; openItems += row.openItems }
  }
  return { counts, scored, average: scored ? Math.round(scores / scored) : null, openItems: knownBacklogs ? openItems : null, knownBacklogs }
}

export function filterHealth(rows: RepositoryHealth[], query: string, status: HealthStatus | 'All', originalOnly: boolean, sort: HealthSort) {
  const term = query.trim().toLowerCase()
  const attention: Record<HealthStatus, number> = { Inactive: 0, Aging: 1, Unknown: 2, Recent: 3, Archived: 4 }
  const descending = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1)
  return rows.filter(row => row.repository.name.toLowerCase().includes(term) &&
    (status === 'All' || row.status === status) && (!originalOnly || !row.repository.fork))
    .sort((a, b) => {
      let difference = 0
      if (sort === 'attention') difference = attention[a.status] - attention[b.status] || descending(a.pushAge, b.pushAge)
      if (sort === 'score') difference = descending(a.score, b.score)
      if (sort === 'backlog') difference = descending(a.openItems, b.openItems)
      return difference || a.repository.name.localeCompare(b.repository.name) || a.repository.id - b.repository.id
    })
}

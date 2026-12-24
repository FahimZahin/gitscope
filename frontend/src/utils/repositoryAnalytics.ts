import type { DeveloperRepository } from '../types/github'

const palette = ['#6366f1', '#f97316', '#eab308', '#10b981', '#0ea5e9', '#ec4899']

export function languageColor(language: string | null): string {
  if (!language) return '#94a3b8'
  let hash = 0
  for (const char of language) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]
}

export function summarizeLanguages(repositories: DeveloperRepository[]) {
  const counts = new Map<string, number>()
  for (const repository of repositories) {
    if (repository.language) {
      counts.set(repository.language, (counts.get(repository.language) ?? 0) + 1)
    }
  }

  const total = [...counts.values()].reduce((sum, count) => sum + count, 0)

  return [...counts.entries()]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([name, value]) => ({
      name,
      value,
      percentage: total ? value / total * 100 : 0,
      color: languageColor(name),
    }))
}

export function summarizeRepositories(repositories: DeveloperRepository[]) {
  const totals = repositories.reduce(
    (summary, repository) => ({
      stars: summary.stars + repository.stars,
      forks: summary.forks + repository.forks,
      original: summary.original + Number(!repository.fork),
      forked: summary.forked + Number(repository.fork),
      archived: summary.archived + Number(repository.archived),
      active: summary.active + Number(!repository.archived),
      top: !summary.top || repository.stars > summary.top.stars
        || (repository.stars === summary.top.stars && repository.name.localeCompare(summary.top.name) < 0)
        ? repository : summary.top,
    }),
    { stars: 0, forks: 0, original: 0, forked: 0, archived: 0, active: 0,
      top: null as DeveloperRepository | null },
  )
  return totals
}

export type RepositorySort = 'stars' | 'forks' | 'updated' | 'created' | 'name'
export type RepositoryKind = 'all' | 'original' | 'forked'
export type RepositoryStatus = 'all' | 'active' | 'archived'

export interface RepositoryFilters {
  query: string
  language: string
  kind: RepositoryKind
  status: RepositoryStatus
  sort: RepositorySort
}

export const defaultRepositoryFilters: RepositoryFilters = {
  query: '',
  language: '',
  kind: 'all',
  status: 'all',
  sort: 'stars',
}

export function filterRepositories(repositories: DeveloperRepository[], filters: RepositoryFilters) {
  const term = filters.query.trim().toLowerCase()
  return repositories.filter((repository) =>
    [repository.name, repository.description ?? '', repository.language ?? '']
      .some((value) => value.toLowerCase().includes(term))
    && (!filters.language || repository.language === filters.language)
    && (filters.kind === 'all' || repository.fork === (filters.kind === 'forked'))
    && (filters.status === 'all' || repository.archived === (filters.status === 'archived')),
  ).sort((a, b) => {
    let difference = 0
    if (filters.sort === 'stars') difference = b.stars - a.stars
    if (filters.sort === 'forks') difference = b.forks - a.forks
    if (filters.sort === 'updated') difference = Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    if (filters.sort === 'created') difference = Date.parse(b.createdAt) - Date.parse(a.createdAt)
    return difference || a.name.localeCompare(b.name) || a.id - b.id
  })
}

/** Calendar months in UTC including the current, potentially incomplete month. */
export function buildRepositoryTimeline(repositories: DeveloperRepository[], months = 12, now = new Date()) {
  const rows = Array.from({ length: months }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months + index + 1, 1))
    return {
      month: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      created: 0,
      lastUpdated: 0,
    }
  })
  const byMonth = new Map(rows.map((row) => [row.month, row]))
  for (const repository of repositories) {
    for (const [field, value] of [['created', repository.createdAt], ['lastUpdated', repository.updatedAt]] as const) {
      const timestamp = Date.parse(value)
      if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue
      const row = byMonth.get(new Date(timestamp).toISOString().slice(0, 7))
      if (row) row[field]++
    }
  }
  return rows
}

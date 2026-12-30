import type { DeveloperRepository } from '../types/github'
import { analyzeRepositoryHealth } from './repositoryHealth.ts'
import type { AnalyticsReport } from './reportExport.ts'

type Metric = 'stars' | 'forks'

function validCount(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

/** Competition rank: tied repositories share a rank; the next rank skips ties. */
export function repositoryStanding(repository: DeveloperRepository, repositories: DeveloperRepository[], metric: Metric) {
  const value = repository[metric]
  const counts = repositories.filter(item => validCount(item[metric])).map(item => item[metric])
  const total = counts.reduce((sum, count) => sum + count, 0)
  const included = repositories.some(item => item.id === repository.id && item[metric] === value)
  if (!included || !validCount(value)) return null
  return {
    value,
    rank: 1 + counts.filter(count => count > value).length,
    peers: counts.length,
    total,
    average: total / counts.length,
    share: total > 0 ? value / total * 100 : null,
  }
}

export function repositoryDetail(repository: DeveloperRepository, repositories: DeveloperRepository[], now: Date) {
  return {
    health: analyzeRepositoryHealth(repository, now),
    stars: repositoryStanding(repository, repositories, 'stars'),
    forks: repositoryStanding(repository, repositories, 'forks'),
    issuesEnabled: typeof repository.issuesEnabled === 'boolean' ? repository.issuesEnabled : null,
  }
}

export function repositoryDetailReport(username: string, repository: DeveloperRepository, repositories: DeveloperRepository[], truncated: boolean, now = new Date()): AnalyticsReport {
  const detail = repositoryDetail(repository, repositories, now)
  const { health } = detail
  const rounded = (value: number | null) => value === null ? null : Number(value.toFixed(2))
  return {
    title: 'Repository detail - ' + username + '/' + repository.name,
    slug: username + '-' + repository.name + '-detail',
    exportedAt: now.toISOString(),
    notes: [
      'Public repository metadata; not commit history, source-code analysis or code quality.',
      (truncated ? 'Truncated set: ' : 'Loaded set: ') + repositories.length + ' public repositories, including forks and archived projects. Ranks share ties and exclude unknown counts.',
      'Shares use total loaded stars or forks, undefined when the total is zero. Open items combine issues and pull requests. Unknown values are blank/N/A.',
      'Maintenance signal: push freshness plus description presence; archived or unknown push dates are unscored.',
    ],
    columns: [{ label: 'Metric', weight: 1 }, { label: 'Value', weight: 2 }],
    rows: [
      ['Repository', username + '/' + repository.name],
      ['Description', repository.description], ['Primary language', repository.language],
      ['Fork', repository.fork], ['Archived', repository.archived],
      ['Stars', detail.stars?.value ?? null], ['Stars rank', detail.stars?.rank ?? null],
      ['Repositories ranked by stars', detail.stars?.peers ?? null],
      ['Share of loaded stars (%)', rounded(detail.stars?.share ?? null)],
      ['Average loaded stars', rounded(detail.stars?.average ?? null)],
      ['Forks received', detail.forks?.value ?? null], ['Forks rank', detail.forks?.rank ?? null],
      ['Repositories ranked by forks', detail.forks?.peers ?? null],
      ['Share of loaded forks (%)', rounded(detail.forks?.share ?? null)],
      ['Average loaded forks', rounded(detail.forks?.average ?? null)],
      ['Created (UTC)', repository.createdAt], ['Updated (UTC)', repository.updatedAt],
      ['Last push (UTC)', health.pushAge === null ? null : repository.pushedAt ?? null],
      ['Age in days', health.age], ['Days since last update', health.updatedAge],
      ['Days since last push', health.pushAge], ['Maintenance status', health.status],
      ['Maintenance signal (0-100)', health.score], ['Issues enabled', detail.issuesEnabled],
      ['Open issues + PRs', health.openItems], ['Suggested review', health.recommendations.join(' ')],
    ],
  }
}

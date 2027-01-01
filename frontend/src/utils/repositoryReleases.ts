import type { RepositoryReleaseHistory } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

export type ReleaseFilter = 'all' | 'stable' | 'prerelease'

export function isRepositoryReleaseHistory(value: unknown): value is RepositoryReleaseHistory {
  if (!value || typeof value !== 'object') return false
  const data = value as RepositoryReleaseHistory
  return typeof data.asOf === 'string' && Number.isFinite(Date.parse(data.asOf))
    && typeof data.truncated === 'boolean'
    && Array.isArray(data.releases) && data.releases.length <= 30
    && data.releases.every(row => row && typeof row.tag === 'string' && row.tag.trim().length > 0 && row.tag.length <= 1024
      && (row.name === null || (typeof row.name === 'string' && Array.from(row.name).length <= 256))
      && typeof row.publishedAt === 'string' && Number.isFinite(Date.parse(row.publishedAt))
      && typeof row.prerelease === 'boolean' && Number.isSafeInteger(row.assetCount) && row.assetCount >= 0)
    && new Set(data.releases.map(row => row.tag)).size === data.releases.length
}

export function filterReleases(history: RepositoryReleaseHistory, filter: ReleaseFilter = 'all', query = '') {
  const term = query.trim().toLowerCase()
  return history.releases.filter(row => (filter === 'all' || row.prerelease === (filter === 'prerelease'))
    && [row.tag, row.name ?? ''].some(text => text.toLowerCase().includes(term)))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.tag.localeCompare(b.tag))
}

export function summarizeReleases(history: RepositoryReleaseHistory) {
  const rows = filterReleases(history)
  const stable = rows.filter(row => !row.prerelease)
  const gaps = rows.slice(1).map((row, index) => (Date.parse(rows[index].publishedAt) - Date.parse(row.publishedAt)) / 86_400_000)
    .sort((a,b) => a-b)
  const middle = Math.floor(gaps.length / 2)
  const medianDays = gaps.length === 0 ? null : gaps.length % 2 ? gaps[middle] : (gaps[middle-1] + gaps[middle]) / 2
  const months = new Map<string, number>()
  for (const row of rows) {
    const month = new Date(row.publishedAt).toISOString().slice(0,7)
    months.set(month, (months.get(month) ?? 0) + 1)
  }
  return { count:rows.length, stable:stable.length, prereleases:rows.length-stable.length,
    latest: rows[0] ?? null, latestStable: stable[0] ?? null, medianDays,
    months: [...months].map(([month,count])=>({month,count})).reverse() }
}

export function repositoryReleaseReport(owner: string, name: string, data: RepositoryReleaseHistory, now = new Date()): AnalyticsReport {
  const summary = summarizeReleases(data)
  return {
    title: 'Repository releases - ' + owner + '/' + name, slug: owner + '-' + name + '-releases', exportedAt: now.toISOString(),
    notes: ['Captured ' + data.asOf + ' UTC; up to 30 releases by creation time, excluding drafts; sorted by publication time.',
      data.truncated ? 'Older records exist; statistics cover loaded published releases only.' : 'Statistics cover returned published releases only.',
      'Regular releases: ' + summary.stable + '; prereleases: ' + summary.prereleases + '; median days between loaded publications: ' + (summary.medianDays === null ? 'N/A' : Number(summary.medianDays.toFixed(2))),
      'All loaded releases, not just the filter. Asset counts exclude generated source archives and are not download counts. GitHub prerelease flag, not semantic version parsing.'],
    columns: [{label:'Tag'},{label:'Release name',weight:2},{label:'Published at (UTC)',weight:1.5},{label:'Prerelease'},{label:'Assets'}],
    rows:filterReleases(data).map(row=>[row.tag,row.name,row.publishedAt,row.prerelease,row.assetCount]),
  }
}

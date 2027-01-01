import type { RepositoryCommitHistory } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

export function isRepositoryName(name: string) {
  return /^[A-Za-z0-9_.-]{1,100}$/.test(name) && name !== '.' && name !== '..'
}

export function isRepositoryCommitHistory(value: unknown): value is RepositoryCommitHistory {
  if (!value || typeof value !== 'object') return false
  const data = value as RepositoryCommitHistory
  return typeof data.asOf === 'string' && Number.isFinite(Date.parse(data.asOf))
    && typeof data.truncated === 'boolean'
    && (data.branch === null || (typeof data.branch === 'string' && data.branch.trim().length > 0 && data.branch.length <= 1024))
    && Array.isArray(data.commits) && data.commits.length <= 50
    && (data.branch !== null || (!data.truncated && data.commits.length === 0))
    && data.commits.every(commit => commit && typeof commit.sha === 'string' && /^[0-9a-f]{40}$/.test(commit.sha)
      && typeof commit.headline === 'string' && Array.from(commit.headline).length <= 256
      && typeof commit.committedAt === 'string' && Number.isFinite(Date.parse(commit.committedAt))
      && (commit.authorLogin === null || (typeof commit.authorLogin === 'string' && commit.authorLogin.trim().length > 0 && commit.authorLogin.length <= 100)))
    && new Set(data.commits.map(commit => commit.sha)).size === data.commits.length
}

export function commitTimeline(history: RepositoryCommitHistory, query = '') {
  const term = query.trim().toLowerCase()
  const commits = history.commits.filter(commit => [commit.headline, commit.sha, commit.authorLogin ?? '']
    .some(field => field.toLowerCase().includes(term)))
    .sort((a,b) => Date.parse(b.committedAt) - Date.parse(a.committedAt) || a.sha.localeCompare(b.sha))
  const days = new Map<string, typeof commits>()
  for (const commit of commits) {
    const day = new Date(commit.committedAt).toISOString().slice(0,10)
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(commit)
  }
  return [...days].map(([day, entries]) => ({ day, entries }))
}

export function repositoryCommitReport(owner: string, name: string, history: RepositoryCommitHistory, now = new Date()): AnalyticsReport {
  return {
    title: 'Repository commit history - ' + owner + '/' + name,
    slug: owner + '-' + name + '-commits',
    exportedAt: now.toISOString(),
    notes: ['Default branch: ' + (history.branch ?? 'None') + '; fetched ' + history.asOf + ' UTC.',
      history.truncated ? 'Capped at 50 commits; older history exists.' : 'All commits returned by the bounded history query.',
      'All loaded commits, not just the current filter. Commit dates in UTC; not developer contribution counts or all branches. Headlines limited to 256 characters; unlinked authors are blank/N/A.'],
    columns: [{label:'Commit SHA', weight:1.4},{label:'Committed at (UTC)',weight:1.3},{label:'Linked author',weight:1},{label:'Headline',weight:3}],
    rows: commitTimeline(history).flatMap(day => day.entries.map(commit => [commit.sha, commit.committedAt, commit.authorLogin, commit.headline])),
  }
}

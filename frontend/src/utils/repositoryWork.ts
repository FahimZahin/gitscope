import type { RepositoryWorkHistory, RepositoryWorkItem } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

export type WorkKind = 'all' | RepositoryWorkItem['kind']
export type WorkState = 'all' | RepositoryWorkItem['state']
const validCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const validDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))

export function isRepositoryWorkHistory(value: unknown): value is RepositoryWorkHistory {
  if (!value || typeof value !== 'object') return false
  const data = value as RepositoryWorkHistory
  return validDate(data.asOf) && typeof data.issuesTruncated === 'boolean' && typeof data.pullsTruncated === 'boolean'
    && Boolean(data.counts) && ['openIssues','closedIssues','openPulls','closedPulls','mergedPulls'].every(key => validCount(data.counts[key as keyof typeof data.counts]))
    && Array.isArray(data.items) && data.items.length <= 40
    && data.items.every(row => row && Number.isSafeInteger(row.number) && row.number > 0
      && (row.kind === 'ISSUE' || row.kind === 'PULL')
      && typeof row.title === 'string' && Array.from(row.title).length <= 256
      && (row.state === 'OPEN' || row.state === 'CLOSED' || (row.kind === 'PULL' && row.state === 'MERGED'))
      && typeof row.draft === 'boolean' && (row.kind === 'PULL' || !row.draft)
      && validDate(row.createdAt)
      && (row.finishedAt === null || (row.state !== 'OPEN' && validDate(row.finishedAt) && Date.parse(row.finishedAt) >= Date.parse(row.createdAt))))
    && new Set(data.items.map(row => row.number)).size === data.items.length
    && data.items.filter(row => row.kind === 'ISSUE').length <= 20 && data.items.filter(row => row.kind === 'PULL').length <= 20
}

export function filterWork(data: RepositoryWorkHistory, kind: WorkKind = 'all', state: WorkState = 'all', query = '') {
  const term = query.trim().toLowerCase()
  return data.items.filter(row => (kind === 'all' || row.kind === kind) && (state === 'all' || row.state === state)
    && [row.title, String(row.number), '#' + row.number].some(text => text.toLowerCase().includes(term)))
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.number-a.number)
}

function medianDuration(rows: RepositoryWorkItem[]) {
  const values = rows.flatMap(row => row.finishedAt === null ? [] : [(Date.parse(row.finishedAt)-Date.parse(row.createdAt))/86_400_000]).sort((a,b)=>a-b)
  const middle = Math.floor(values.length/2)
  return {count:values.length, days:values.length === 0 ? null : values.length % 2 ? values[middle] : (values[middle-1]+values[middle])/2}
}

export function summarizeWork(data: RepositoryWorkHistory) {
  const counts = data.counts
  const resolvedPulls = counts.closedPulls + counts.mergedPulls
  return {
    mergeShare: resolvedPulls === 0 ? null : 100*counts.mergedPulls/resolvedPulls,
    issueDuration: medianDuration(data.items.filter(row=>row.kind === 'ISSUE' && row.state === 'CLOSED')),
    mergeDuration: medianDuration(data.items.filter(row=>row.kind === 'PULL' && row.state === 'MERGED')),
    loadedIssues:data.items.filter(row=>row.kind === 'ISSUE').length,
    loadedPulls:data.items.filter(row=>row.kind === 'PULL').length,
  }
}

export function repositoryWorkReport(owner: string, name: string, data: RepositoryWorkHistory, now = new Date()): AnalyticsReport {
  const s = summarizeWork(data)
  const duration = (value:number|null) => value === null ? 'N/A' : Number(value.toFixed(2))
  return {
    title:'Repository issues and pull requests - ' + owner + '/' + name, slug:owner+'-'+name+'-work', exportedAt:now.toISOString(),
    notes:['Captured ' + data.asOf + ' UTC. GitHub repository counts: open issues ' + data.counts.openIssues + '; closed issues ' + data.counts.closedIssues + '; open PRs ' + data.counts.openPulls + '; closed unmerged PRs ' + data.counts.closedPulls + '; merged PRs ' + data.counts.mergedPulls + '.',
      'Merge share among resolved PRs (%): ' + duration(s.mergeShare) + '. Open PRs excluded; not a review-quality metric.',
      'Loaded sample: ' + s.loadedIssues + ' issues and ' + s.loadedPulls + ' PRs ordered by creation; older issue records: ' + data.issuesTruncated + '; older PR records: ' + data.pullsTruncated + '.',
      'Median issue closing days: ' + duration(s.issueDuration.days) + ' ('+s.issueDuration.count+' timed items); median PR merging days: ' + duration(s.mergeDuration.days) + ' ('+s.mergeDuration.count+' timed items). Elapsed creation to reported close/merge; reopened work may differ.',
      'All loaded items, not just current filter.'],
    columns:[{label:'Number'},{label:'Kind'},{label:'Title',weight:2.5},{label:'State'},{label:'Draft'},{label:'Created (UTC)',weight:1.5},{label:'Closed/merged (UTC)',weight:1.5}],
    rows:filterWork(data).map(row=>[row.number,row.kind,row.title,row.state,row.draft,row.createdAt,row.finishedAt]),
  }
}

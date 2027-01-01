import { useEffect, useRef, useState } from 'react'
import { ExternalLink, GitPullRequest, CircleDot } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { fetchRepositoryWork, GitHubApiError } from '../../services/githubApi'
import { filterWork, summarizeWork, repositoryWorkReport, type WorkKind, type WorkState } from '../../utils/repositoryWork'
import { remainingSeconds, formatCooldown } from '../../utils/rateLimit'
import type { RepositoryWorkHistory } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function RepositoryWorkAnalytics({ owner, name }: { owner: string; name: string }) {
  const { t, number, date, known } = useLocale()
  const [data, setData] = useState<RepositoryWorkHistory | null>(null)
  const [error, setError] = useState<GitHubApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<WorkKind>('all')
  const [state, setState] = useState<WorkState>('all')
  const [now, setNow] = useState(Date.now)
  const controller = useRef<AbortController | null>(null)
  const remaining = remainingSeconds(error?.retryAt ?? null, now)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (!error?.retryAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [error?.retryAt])

  async function load() {
    if (controller.current || remaining > 0) return
    const request = new AbortController()
    controller.current = request
    setLoading(true)
    setError(null)
    setData(null)
    try {
      const result = await fetchRepositoryWork(owner, name, request.signal)
      if (!request.signal.aborted) setData(result)
    } catch (reason) {
      if (!request.signal.aborted) {
        setNow(Date.now())
        setError(reason instanceof GitHubApiError ? reason : new GitHubApiError(0, 'Unable to load repository issue and pull request analytics.'))
      }
    } finally {
      if (controller.current === request) controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const summary = data ? summarizeWork(data) : null
  const rows = data ? filterWork(data, kind, state, query) : []
  const dateUtc = (value: string) => date(value, { year:'numeric', month:'short', day:'numeric', timeZone:'UTC' })
  const duration = (value: number | null) => value === null ? t('Unavailable') : t('{count} days', { count:number(Number(value.toFixed(2))) })
  const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50'
  const field = 'rounded-xl border border-border bg-background px-3 py-2 text-sm'
  const stateLabel = {OPEN:t('Open'), CLOSED:t('Closed'), MERGED:t('Merged')}
  return <section className="panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">{t('Issue and pull request analytics')}</h3>
        <p className="mt-1 text-xs text-muted">{t('Repository work counts and recent items. GitHub authentication is required.')}</p>
      </div>
      {!data && <button type="button" className={button} disabled={loading || remaining > 0} onClick={load}>{loading?t('Loading work…'):error?t('Try again'):t('Load issue and PR analytics')}</button>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-muted">{t('Loading work…')}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-muted"><p>{known(error.message)}</p>
      {remaining>0 && <p className="mt-1 font-semibold text-primary">{t('Retry in {duration}',{duration:formatCooldown(remaining)})}</p>}
    </div>}
    {data && summary && <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-xs text-muted">
          <p>{t('Captured {date}',{date:dateUtc(data.asOf)})}</p>
          <p>{t('GitHub repository counts are separate from the recent-item sample.')}</p>
        </div>
        <ReportExport create={()=>repositoryWorkReport(owner,name,data)} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          [t('Open issues'),number(data.counts.openIssues)],
          [t('Closed issues'),number(data.counts.closedIssues)],
          [t('Open pull requests'),number(data.counts.openPulls)],
          [t('Closed unmerged PRs'),number(data.counts.closedPulls)],
          [t('Merged pull requests'),number(data.counts.mergedPulls)],
          [t('Merged share of resolved PRs'),summary.mergeShare===null?t('Unavailable'):number(Number(summary.mergeShare.toFixed(2)))+'%'],
        ].map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-border p-3"><p className="text-xs text-muted">{label}</p><p className="mt-2 break-words text-xl font-bold tabular-nums">{value}</p></div>)}
      </div>
      <p className="text-xs text-muted">{t('Merge share excludes open pull requests and is not a quality score.')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[{label:t('Median issue closing time'),value:summary.issueDuration},{label:t('Median PR merging time'),value:summary.mergeDuration}].map(({label,value})=>
          <div key={label} className="rounded-xl bg-background p-3"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-semibold">{duration(value.days)}</p><p className="mt-1 text-xs text-muted">{t('{count} timed items in sample',{count:number(value.count)})}</p></div>)}
      </div>
      <div>
        <h4 className="text-sm font-semibold">{t('Recent issues and pull requests')}</h4>
        <p className="mt-1 text-xs text-muted">{t('{issues} issues and {pulls} pull requests loaded (up to 20 each).',{issues:number(summary.loadedIssues),pulls:number(summary.loadedPulls)})}</p>
        {data.issuesTruncated && <p className="mt-1 text-xs font-medium text-primary">{t('Older issue records exist.')}</p>}
        {data.pullsTruncated && <p className="mt-1 text-xs font-medium text-primary">{t('Older pull request records exist.')}</p>}
      </div>
      {data.items.length>0 ? <>
        <div className="flex flex-wrap gap-2">
          <input type="search" aria-label={t('Search issues and pull requests')} placeholder={t('Search issues and pull requests')} value={query} onChange={e=>setQuery(e.target.value)} className={field+' min-w-0 flex-1'} />
          <select aria-label={t('Filter work type')} value={kind} onChange={e=>setKind(e.target.value as WorkKind)} className={field}>
            <option value="all">{t('All work types')}</option><option value="ISSUE">{t('Issues')}</option><option value="PULL">{t('Pull requests')}</option>
          </select>
          <select aria-label={t('Filter work state')} value={state} onChange={e=>setState(e.target.value as WorkState)} className={field}>
            <option value="all">{t('All statuses')}</option><option value="OPEN">{stateLabel.OPEN}</option><option value="CLOSED">{stateLabel.CLOSED}</option><option value="MERGED">{stateLabel.MERGED}</option>
          </select>
        </div>
        {rows.length===0 && <p className="text-sm text-muted">{t('No matching work items')}</p>}
        <ol className="divide-y divide-border rounded-xl border border-border">
          {rows.map(row=>{
            const Icon=row.kind==='ISSUE'?CircleDot:GitPullRequest
            return <li key={row.number} className="flex items-start gap-3 p-3">
              <Icon size={18} className="mt-0.5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold">{row.title || '#'+number(row.number)}</p>
                <p className="mt-1 text-xs text-muted">#{number(row.number)} · {row.kind==='ISSUE'?t('Issue'):t('Pull request')} · {stateLabel[row.state]}{row.draft?' · '+t('Draft'):''}</p>
                <p className="mt-1 text-xs text-muted">{t('Created')}: {dateUtc(row.createdAt)}{row.finishedAt?' · '+stateLabel[row.state]+': '+dateUtc(row.finishedAt):''}</p>
              </div>
              <a href={'https://github.com/'+encodeURIComponent(owner)+'/'+encodeURIComponent(name)+(row.kind==='ISSUE'?'/issues/':'/pull/')+row.number} target="_blank" rel="noreferrer" aria-label={t('View item {number} on GitHub',{number:row.number})} className="shrink-0 rounded-lg border border-border p-2 text-primary hover:bg-primary-soft"><ExternalLink size={16}/></a>
            </li>
          })}
        </ol>
      </>:<p className="text-sm text-muted">{t('No issues or pull requests in the loaded records.')}</p>}
      <p className="text-xs text-muted">{t('Dates are UTC. Durations use sampled creation and closing or merging dates; reopened work may differ.')}</p>
    </div>}
  </section>
}

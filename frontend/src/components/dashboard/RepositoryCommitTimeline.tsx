import { useEffect, useState, useRef } from 'react'
import { GitCommitHorizontal, ExternalLink } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { fetchRepositoryCommits, GitHubApiError } from '../../services/githubApi'
import { commitTimeline, repositoryCommitReport } from '../../utils/repositoryCommits'
import { remainingSeconds, formatCooldown } from '../../utils/rateLimit'
import type { RepositoryCommitHistory } from '../../types/github'
import ReportExport from '../ui/ReportExport'
import RepositoryContributorAnalytics from './RepositoryContributorAnalytics'

export default function RepositoryCommitTimeline({ owner, name }: { owner: string; name: string }) {
  const { t, number, date, known } = useLocale()
  const [data, setData] = useState<RepositoryCommitHistory | null>(null)
  const [error, setError] = useState<GitHubApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'commits' | 'contributors'>('commits')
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
      const result = await fetchRepositoryCommits(owner, name, request.signal)
      if (!request.signal.aborted) setData(result)
    } catch (reason) {
      if (!request.signal.aborted) {
        setNow(Date.now())
        setError(reason instanceof GitHubApiError ? reason : new GitHubApiError(0, 'Unable to load repository commit history.'))
      }
    } finally {
      if (controller.current === request) controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const groups = data ? commitTimeline(data, query) : []
  const dateUtc = (value: string) => date(value, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
  const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50'

  return <section className="panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">{t('Commit history')}</h3>
        <p className="mt-1 text-xs text-muted">{t('Recent commits on the default branch. GitHub authentication is required.')}</p>
      </div>
      {!data && <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={loading || remaining > 0} onClick={() => { if (!error) setView('commits'); void load() }}>{loading ? t('Loading commits…') : error ? t('Try again') : t('Load commit history')}</button>
        <button type="button" className={button} disabled={loading || remaining > 0} onClick={() => { setView('contributors'); void load() }}>{t('Load contributor analytics')}</button>
      </div>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-muted">{t('Loading commits…')}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-muted">
      <p>{known(error.message)}</p>
      {remaining > 0 && <p className="mt-1 font-semibold text-primary">{t('Retry in {duration}', {duration: formatCooldown(remaining)})}</p>}
    </div>}
    {data && <div role="group" aria-label={t('Commit analytics view')} className="mt-4 flex flex-wrap gap-2">
      <button type="button" aria-pressed={view==='commits'} onClick={()=>setView('commits')} className={button+(view==='commits'?' bg-primary-soft':'')}>{t('Commit timeline')}</button>
      <button type="button" aria-pressed={view==='contributors'} onClick={()=>setView('contributors')} className={button+(view==='contributors'?' bg-primary-soft':'')}>{t('Repository contributor analytics')}</button>
    </div>}
    {data && view==='contributors' && <div className="mt-4"><RepositoryContributorAnalytics owner={owner} name={name} history={data} /></div>}
    {data && view==='commits' && <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1 text-sm text-muted">
          <p className="break-all">{t('Default branch')}: <strong className="text-content">{data.branch ?? t('Unavailable')}</strong></p>
          <p>{t('{count} loaded commits', {count:number(data.commits.length)})} · {t('Captured {date}', { date: dateUtc(data.asOf) })}</p>
          {data.truncated && <p>{t('Limited to 50 commits; older history exists.')}</p>}
        </div>
        <ReportExport create={() => repositoryCommitReport(owner, name, data)} />
      </div>
      {data.commits.length > 0 ? <>
        <input type="search" aria-label={t('Search commits')} placeholder={t('Search commits')} value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        {groups.length === 0 && <p className="text-sm text-muted">{t('No matching commits')}</p>}
        {groups.map(({day, entries}) => <div key={day}>
          <h4 className="mb-2 flex items-center justify-between text-xs font-semibold text-muted"><span>{dateUtc(day)}</span><span>{t('{count} commits', {count:number(entries.length)})}</span></h4>
          <ol className="divide-y divide-border rounded-xl border border-border">
            {entries.map(commit => <li key={commit.sha} className="flex items-start gap-3 p-3">
              <GitCommitHorizontal size={18} className="mt-0.5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">{commit.headline || t('No commit headline')}</p>
                <p className="mt-1 break-words text-xs text-muted">{commit.authorLogin ? '@' + commit.authorLogin : t('Unlinked author')}</p>
              </div>
              <a href={'https://github.com/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/commit/' + commit.sha} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline" aria-label={t('View commit {sha} on GitHub', {sha:commit.sha.slice(0,7)})}>{commit.sha.slice(0,7)} <ExternalLink size={12} /></a>
            </li>)}
          </ol>
        </div>)}
      </> : <p className="text-sm text-muted">{t('No commits returned for the default branch.')}</p>}
      <p className="text-xs text-muted">{t('Dates are UTC. The timeline shows loaded commits, not all branches or developer contributions.')}</p>
    </div>}
  </section>
}

import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Tag } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { fetchRepositoryReleases, GitHubApiError } from '../../services/githubApi'
import { filterReleases, summarizeReleases, repositoryReleaseReport, type ReleaseFilter } from '../../utils/repositoryReleases'
import { remainingSeconds, formatCooldown } from '../../utils/rateLimit'
import type { RepositoryReleaseHistory } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function RepositoryReleaseAnalytics({ owner, name }: { owner: string; name: string }) {
  const { t, number, date, known } = useLocale()
  const [data, setData] = useState<RepositoryReleaseHistory | null>(null)
  const [error, setError] = useState<GitHubApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ReleaseFilter>('all')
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
      const result = await fetchRepositoryReleases(owner, name, request.signal)
      if (!request.signal.aborted) setData(result)
    } catch (reason) {
      if (!request.signal.aborted) {
        setNow(Date.now())
        setError(reason instanceof GitHubApiError ? reason : new GitHubApiError(0, 'Unable to load repository releases.'))
      }
    } finally {
      if (controller.current === request) controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const summary = data ? summarizeReleases(data) : null
  const rows = data ? filterReleases(data, filter, query) : []
  const dateUtc = (value: string) => date(value, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
  const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50'
  const field = 'rounded-xl border border-border bg-background px-3 py-2 text-sm'
  return <section className="panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="font-semibold">{t('Release analytics')}</h3>
        <p className="mt-1 text-xs text-muted">{t('Published versions and release activity. GitHub authentication is required.')}</p>
      </div>
      {!data && <button type="button" className={button} disabled={loading || remaining > 0} onClick={load}>{loading ? t('Loading releases…') : error ? t('Try again') : t('Load releases')}</button>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-muted">{t('Loading releases…')}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-muted"><p>{known(error.message)}</p>
      {remaining > 0 && <p className="mt-1 font-semibold text-primary">{t('Retry in {duration}', { duration: formatCooldown(remaining) })}</p>}
    </div>}
    {data && summary && <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-xs text-muted">
          <p>{t('Captured {date}', { date: dateUtc(data.asOf) })}</p>
          <p>{t('Up to 30 release records by creation time, excluding drafts. Statistics use loaded publications only.')}</p>
          {data.truncated && <p className="font-medium text-primary">{t('Older release records exist.')}</p>}
        </div>
        <ReportExport create={() => repositoryReleaseReport(owner, name, data)} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t('Loaded releases'), number(summary.count)],
          [t('Regular releases'), number(summary.stable)],
          [t('Prereleases'), number(summary.prereleases)],
          [t('Median publication gap'), summary.medianDays === null ? t('Unavailable') : t('{count} days', {count:number(Number(summary.medianDays.toFixed(2)))})],
        ].map(([label,value]) => <div key={label} className="min-w-0 rounded-xl border border-border p-3">
          <p className="text-xs text-muted">{label}</p><p className="mt-2 break-words text-xl font-bold tabular-nums">{value}</p>
        </div>)}
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        {[{label:t('Most recently published in sample'), row:summary.latest},{label:t('Latest regular release in sample'), row:summary.latestStable}].map(({label, row}) =>
          <div key={label} className="min-w-0 rounded-xl bg-background p-3"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-all text-sm font-semibold">{row ? row.tag + ' · ' + dateUtc(row.publishedAt) : t('Unavailable')}</dd></div>)}
      </dl>
      {summary.months.length > 0 && <div>
        <h4 className="text-sm font-semibold">{t('Observed monthly releases')}</h4>
        <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
          {summary.months.map(row => <div key={row.month} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2 text-xs">
            <span className="text-muted">{date(row.month + '-01', {year:'numeric',month:'short',timeZone:'UTC'})}</span>
            <progress aria-label={row.month + ' — ' + t('Loaded releases')} className="h-2 w-full accent-indigo-500" max={Math.max(...summary.months.map(month => month.count))} value={row.count} />
            <span className="text-right tabular-nums">{number(row.count)}</span>
          </div>)}
        </div>
      </div>}
      {data.releases.length > 0 ? <>
        <div className="flex flex-wrap gap-2">
          <input type="search" aria-label={t('Search releases')} placeholder={t('Search releases')} value={query} onChange={event=>setQuery(event.target.value)} className={field + ' min-w-0 flex-1'} />
          <select aria-label={t('Filter release type')} value={filter} onChange={event=>setFilter(event.target.value as ReleaseFilter)} className={field}>
            <option value="all">{t('All releases')}</option><option value="stable">{t('Regular releases')}</option><option value="prerelease">{t('Prereleases')}</option>
          </select>
        </div>
        {rows.length === 0 && <p className="text-sm text-muted">{t('No matching releases')}</p>}
        <ol className="divide-y divide-border rounded-xl border border-border">
          {rows.map(row => <li key={row.tag} className="flex items-start gap-3 p-3">
            <Tag size={18} className="mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-semibold">{row.tag}</p>
              {row.name && row.name !== row.tag && <p className="mt-1 break-words text-sm text-muted">{row.name}</p>}
              <p className="mt-1 text-xs text-muted">{dateUtc(row.publishedAt)} · {row.prerelease ? t('Prerelease') : t('Regular release')} · {t('{count} release assets', {count:number(row.assetCount)})}</p>
            </div>
            <a href={'https://github.com/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/releases/tag/' + encodeURIComponent(row.tag)} target="_blank" rel="noreferrer" aria-label={t('View release {tag} on GitHub', {tag:row.tag})} className="shrink-0 rounded-lg border border-border p-2 text-primary hover:bg-primary-soft"><ExternalLink size={16} /></a>
          </li>)}
        </ol>
      </> : <p className="text-sm text-muted">{t('No published releases in the loaded records.')}</p>}
      <p className="text-xs text-muted">{t('Dates are UTC. Asset counts are not downloads. Release type follows GitHub, not version naming.')}</p>
    </div>}
  </section>
}

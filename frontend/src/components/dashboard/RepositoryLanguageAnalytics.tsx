import { useEffect, useRef, useState } from 'react'
import { Code2 } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { fetchRepositoryLanguages, GitHubApiError } from '../../services/githubApi'
import { filterRepositoryLanguages, summarizeRepositoryLanguages, repositoryLanguageReport } from '../../utils/repositoryLanguages'
import { remainingSeconds, formatCooldown } from '../../utils/rateLimit'
import type { RepositoryLanguageComposition } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function RepositoryLanguageAnalytics({ owner, name }: { owner: string; name: string }) {
  const { t, number, date, known } = useLocale()
  const [data, setData] = useState<RepositoryLanguageComposition | null>(null)
  const [error, setError] = useState<GitHubApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'size'|'name'>('size')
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
      const result = await fetchRepositoryLanguages(owner, name, request.signal)
      if (!request.signal.aborted) setData(result)
    } catch (reason) {
      if (!request.signal.aborted) {
        setNow(Date.now())
        setError(reason instanceof GitHubApiError ? reason : new GitHubApiError(0, 'Unable to load repository language composition.'))
      }
    } finally {
      if (controller.current === request) controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const summary = data ? summarizeRepositoryLanguages(data) : null
  const rows = data ? filterRepositoryLanguages(data,query,sort) : []
  const percent = (value:number|null) => value===null?t('Unavailable'):number(Number(value.toFixed(2)))+'%'
  const bytes = (value:number) => t('{count} bytes',{count:number(value)})
  const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50'
  const field = 'rounded-xl border border-border bg-background px-3 py-2 text-sm'
  return <section aria-label={t('Repository language composition')} className="panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">{t('Repository language composition')}</h3>
        <p className="mt-1 text-xs text-muted">{t('GitHub-classified bytes by language. GitHub authentication is required.')}</p>
      </div>
      {!data && <button type="button" className={button} disabled={loading || remaining>0} onClick={load}>{loading?t('Loading languages…'):error?t('Try again'):t('Load language composition')}</button>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-muted">{t('Loading languages…')}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-muted"><p>{known(error.message)}</p>
      {remaining>0 && <p className="mt-1 font-semibold text-primary">{t('Retry in {duration}',{duration:formatCooldown(remaining)})}</p>}
    </div>}
    {data && summary && <div className="mt-4 space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <p className="text-xs text-muted">{t('Captured {date}',{date:date(data.asOf,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})})}</p>
        <ReportExport create={()=>repositoryLanguageReport(owner,name,data)}/>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[[t('Classified bytes'),number(data.totalBytes)],[t('Reported languages'),number(data.totalCount)],[t('Largest reported language'),summary.dominant?.name??t('Unavailable')]].map(([label,value])=>
          <div key={label} className="min-w-0 rounded-xl border border-border p-3"><p className="text-xs text-muted">{label}</p><p className="mt-2 break-words text-lg font-bold tabular-nums">{value}</p></div>)}
      </div>
      {data.truncated && <p className="text-xs text-muted">{t('Up to 100 languages loaded; {count} unlisted languages account for {share}.',{count:number(summary.omittedCount),share:percent(summary.omittedShare)})}</p>}
      {data.totalBytes>0 ? <>
        <div className="space-y-1">
          <div className="flex justify-between gap-2 text-xs text-muted"><span>{t('Loaded byte coverage')}</span><span>{percent(summary.coverage)}</span></div>
          <progress aria-label={t('Loaded byte coverage')} className="h-2 w-full accent-indigo-500" max={data.totalBytes} value={summary.loadedBytes}/>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="search" aria-label={t('Search languages')} placeholder={t('Search languages')} value={query} onChange={e=>setQuery(e.target.value)} className={field+' min-w-0 flex-1'}/>
          <select aria-label={t('Sort languages')} value={sort} onChange={e=>setSort(e.target.value as 'size'|'name')} className={field}>
            <option value="size">{t('Most bytes')}</option><option value="name">{t('Language name')}</option>
          </select>
        </div>
        {rows.length===0 && <p className="text-sm text-muted">{t('No matching languages')}</p>}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {rows.map(row=><li key={row.name} className="p-3">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold break-all">{row.name}</span><span className="text-muted tabular-nums">{bytes(row.bytes)} · {percent(row.share)}</span></div>
            <progress aria-label={t('Byte share for {language}',{language:row.name})} className="mt-2 h-2 w-full accent-indigo-500" max={data.totalBytes} value={row.bytes}/>
          </li>)}
          {data.truncated && <li className="p-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><span>{t('Unlisted languages')}</span><span className="text-muted">{bytes(summary.omittedBytes)} · {percent(summary.omittedShare)}</span></div>
            <progress aria-label={t('Unlisted languages')} className="mt-2 h-2 w-full accent-gray-500" max={data.totalBytes} value={summary.omittedBytes}/></li>}
        </ul>
      </>:<p className="flex items-center gap-2 text-sm text-muted"><Code2 size={18}/>{t('No classified language bytes reported.')}</p>}
      <p className="text-xs text-muted">{t('Shares use GitHub-classified bytes, not repository disk size, line counts or developer effort.')}</p>
    </div>}
  </section>
}

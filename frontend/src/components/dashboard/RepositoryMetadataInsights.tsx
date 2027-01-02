import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { fetchRepositoryMetadata, GitHubApiError } from '../../services/githubApi'
import { filterTopics, licenseStatus, repositoryMetadataReport, metadataFlags } from '../../utils/repositoryMetadata'
import { remainingSeconds, formatCooldown } from '../../utils/rateLimit'
import type { RepositoryProjectMetadata } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function RepositoryMetadataInsights({ owner, name }: { owner: string; name: string }) {
  const { t, number, date, known } = useLocale()
  const [data, setData] = useState<RepositoryProjectMetadata | null>(null)
  const [error, setError] = useState<GitHubApiError | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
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
      const result = await fetchRepositoryMetadata(owner, name, request.signal)
      if (!request.signal.aborted) setData(result)
    } catch (reason) {
      if (!request.signal.aborted) {
        setNow(Date.now())
        setError(reason instanceof GitHubApiError ? reason : new GitHubApiError(0, 'Unable to load repository project metadata.'))
      }
    } finally {
      if (controller.current === request) controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  const status = data ? licenseStatus(data) : null
  const labels = [t('Empty repository'),t('Template repository'),t('Issues enabled'),t('Pull requests enabled'),t('Wiki enabled'),t('Discussions enabled')]
  const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50'
  const repoUrl = 'https://github.com/'+encodeURIComponent(owner)+'/'+encodeURIComponent(name)
  return <section aria-label={t('Repository license and metadata')} className="panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">{t('Repository license and metadata')}</h3>
        <p className="mt-1 text-xs text-muted">{t('License detection, project topics and repository settings. GitHub authentication is required.')}</p>
      </div>
      {!data && <button type="button" className={button} disabled={loading || remaining>0} onClick={load}>{loading?t('Loading metadata…'):error?t('Try again'):t('Load project metadata')}</button>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-muted">{t('Loading metadata…')}</p>}
    {error && <div role="alert" className="mt-3 text-sm text-muted"><p>{known(error.message)}</p>
      {remaining>0 && <p className="mt-1 font-semibold text-primary">{t('Retry in {duration}',{duration:formatCooldown(remaining)})}</p>}
    </div>}
    {data && <div className="mt-4 space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <p className="text-xs text-muted">{t('Captured {date}',{date:date(data.asOf,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})})}</p>
        <ReportExport create={()=>repositoryMetadataReport(owner,name,data)}/>
      </div>
      <div className="rounded-xl border border-border p-3">
        <h4 className="text-sm font-semibold">{t('Reported license')}</h4>
        <p className="mt-2 text-sm font-semibold text-primary">{status==='identified'?t('GitHub identified a license'):status==='unclassified'?t('Unclassified license metadata'):t('No license reported')}</p>
        {data.license && <dl className="mt-2 grid gap-2 sm:grid-cols-2 text-sm">
          <div><dt className="text-xs text-muted">{t('License name')}</dt><dd className="break-words">{data.license.name}</dd></div>
          <div><dt className="text-xs text-muted">{t('SPDX identifier')}</dt><dd className="break-words">{data.license.spdxId??t('Unavailable')}</dd></div>
        </dl>}
        <p className="mt-2 text-xs text-muted">{t('GitHub license metadata does not establish reuse rights. Review the actual repository license and applicable terms.')}</p>
        <a href={repoUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">{t('Review repository on GitHub')} <ExternalLink size={13}/></a>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-3"><dt className="text-xs text-muted">{t('Default branch')}</dt><dd className="mt-1 break-all text-sm font-medium">{data.defaultBranch??t('Not specified')}</dd></div>
        <div className="rounded-xl border border-border p-3"><dt className="text-xs text-muted">{t('Project homepage')}</dt><dd className="mt-1 break-all text-sm font-medium">{data.homepage??t('Not specified')}</dd></div>
      </dl>
      <div>
        <h4 className="text-sm font-semibold">{t('Repository feature settings')}</h4>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {metadataFlags.map((key,i)=><div key={key} className="rounded-xl bg-background p-3"><dt className="text-xs text-muted">{labels[i]}</dt><dd className="mt-1 text-sm font-semibold">{data[key]?t('Yes'):t('No')}</dd></div>)}
        </dl>
        <p className="mt-2 text-xs text-muted">{t('Settings are reported flags, not evidence of documentation quality or security.')}</p>
      </div>
      <div>
        <h4 className="text-sm font-semibold">{t('Project topics')}</h4>
        <p className="mt-1 text-xs text-muted">{t('{loaded} of {total} topics loaded',{loaded:number(data.topics.length),total:number(data.topicCount)})}</p>
        {data.topicsTruncated && <p className="mt-1 text-xs text-muted">{t('Only the first 20 topics are loaded.')}</p>}
        {data.topics.length>0 ? <>
          <input type="search" aria-label={t('Search project topics')} placeholder={t('Search project topics')} value={query} onChange={event=>setQuery(event.target.value)} className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"/>
          {filterTopics(data,query).length===0?<p className="mt-2 text-sm text-muted">{t('No matching topics')}</p>:<ul className="mt-3 flex flex-wrap gap-2">{filterTopics(data,query).map(topic=><li key={topic} className="max-w-full break-all rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">{topic}</li>)}</ul>}
        </>:<p className="mt-2 text-sm text-muted">{t('No topics reported')}</p>}
      </div>
    </div>}
  </section>
}

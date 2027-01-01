import { useState } from 'react'
import { ExternalLink, UsersRound } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import { isValidUsername } from '../../utils/githubUsername'
import { filterRepositoryContributors, repositoryContributorReport, summarizeRepositoryContributors, type ContributorSort } from '../../utils/repositoryContributors'
import type { RepositoryCommitHistory } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function RepositoryContributorAnalytics({ owner,name,history }: {owner:string;name:string;history:RepositoryCommitHistory}) {
  const {t,number,date}=useLocale()
  const [query,setQuery]=useState('')
  const [sort,setSort]=useState<ContributorSort>('commits')
  const s=summarizeRepositoryContributors(history)
  const rows=filterRepositoryContributors(s.ranked,query,sort)
  const percentage=(value:number|null)=>value===null?t('Unavailable'):number(Number(value.toFixed(2)))+'%'
  const dateUtc=(value:string)=>date(value,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})
  const field='rounded-xl border border-border bg-background px-3 py-2 text-sm'
  return <section aria-label={t('Repository contributor analytics')} className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h4 className="font-semibold">{t('Contributor sample')}</h4>
        <p className="mt-1 break-words text-xs text-muted">{t('Based on up to 50 default-branch commits, not all-time contributors.')} {t('Default branch')}: {history.branch??t('Unavailable')}</p>
        <p className="mt-1 text-xs text-muted">{t('{count} loaded commits',{count:number(s.total)})} · {t('Captured {date}',{date:dateUtc(history.asOf)})}{history.truncated?' · '+t('Limited to 50 commits; older history exists.'):''}</p>
      </div>
      <ReportExport create={()=>repositoryContributorReport(owner,name,history)} />
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        [t('Distinct linked accounts'),number(s.ranked.length)],
        [t('Linked commits'),number(s.linked)],
        [t('Unlinked commits'),number(s.unlinked)],
        [t('Top three account share'),percentage(s.topThreeShare)],
      ].map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-border p-3"><p className="text-xs text-muted">{label}</p><p className="mt-2 break-words text-xl font-bold tabular-nums">{value}</p></div>)}
    </div>
    {s.total>0 && <div className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted"><span>{t('Linked commit coverage')}: {percentage(s.linkedShare)}</span><span>{t('Unlinked share')}: {percentage(s.unlinkedShare)}</span></div>
      <progress className="h-2 w-full accent-indigo-500" value={s.linked} max={s.total} aria-label={t('Linked commit coverage')} />
    </div>}
    {s.ranked.length>0 ? <>
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label={t('Search contributors')} placeholder={t('Search contributors')} value={query} onChange={e=>setQuery(e.target.value)} className={field+' min-w-0 flex-1'} />
        <select value={sort} onChange={e=>setSort(e.target.value as ContributorSort)} aria-label={t('Sort contributors')} className={field}>
          <option value="commits">{t('Most sample commits')}</option><option value="recent">{t('Most recent activity')}</option><option value="login">{t('Account name')}</option>
        </select>
      </div>
      {rows.length===0 && <p className="text-sm text-muted">{t('No matching contributors')}</p>}
      <ol className="divide-y divide-border rounded-xl border border-border">
        {rows.map(row=><li key={row.login.toLowerCase()} className="flex items-start gap-3 p-3">
          <span className="w-8 shrink-0 rounded-lg bg-primary-soft py-1 text-center text-xs font-semibold text-primary" aria-label={t('Sample rank {rank}',{rank:number(row.rank)})}>#{number(row.rank)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {isValidUsername(row.login)?<a href={'https://github.com/'+encodeURIComponent(row.login)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"><span className="break-all">@{row.login}</span><ExternalLink size={12} className="shrink-0"/></a>:<span className="break-all text-sm font-semibold">@{row.login}</span>}
              <span className="text-xs font-medium tabular-nums">{t('{count} commits',{count:number(row.commits)})} · {percentage(row.share)}</span>
            </div>
            <progress aria-label={t('Sample share for {login}',{login:row.login})} value={row.commits} max={s.total} className="mt-2 h-2 w-full accent-indigo-500" />
            <p className="mt-1 text-xs text-muted">{t('{count} observed active days',{count:number(row.activeDays)})} · {t('Latest observed commit')}: {dateUtc(row.latest)}</p>
          </div>
        </li>)}
      </ol>
    </>:<div className="flex items-center gap-2 text-sm text-muted"><UsersRound size={18}/>{t('No linked contributors in the loaded commits.')}</div>}
    <p className="text-xs text-muted">{t('Shares use all loaded commits. Ties share a rank. Unlinked commits are not one contributor; co-authors and committers are not inferred. Dates are UTC.')}</p>
  </section>
}

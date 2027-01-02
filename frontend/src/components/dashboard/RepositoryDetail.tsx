import { useEffect, useId, useRef, useState } from 'react'
import { ExternalLink, GitFork, Star, X } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import type { DeveloperRepository } from '../../types/github'
import { repositoryDetail, repositoryDetailReport, type repositoryStanding } from '../../utils/repositoryDetail'
import ReportExport from '../ui/ReportExport'
import RepositoryCommitTimeline from './RepositoryCommitTimeline'
import RepositoryReleaseAnalytics from './RepositoryReleaseAnalytics'
import RepositoryMetadataInsights from './RepositoryMetadataInsights'
import RepositoryLanguageAnalytics from './RepositoryLanguageAnalytics'
import RepositoryWorkAnalytics from './RepositoryWorkAnalytics'

type Standing = ReturnType<typeof repositoryStanding>

function MetricCard({ label, standing, icon: Icon }: { label: string; standing: Standing; icon: typeof Star }) {
  const { t, number } = useLocale()
  const format = (value: number) => number(Number(value.toFixed(2)))
  return <section className="panel min-w-0 p-4">
    <div className="flex items-center justify-between gap-2 text-sm text-muted"><h3>{label}</h3><Icon size={19} className="shrink-0 text-primary" /></div>
    <p className="mt-2 text-3xl font-bold tabular-nums">{standing ? number(standing.value) : t('Unavailable')}</p>
    {standing && <>
      <p className="mt-2 text-sm font-semibold text-primary">{t('Rank {rank} of {count}', { rank: number(standing.rank), count: number(standing.peers) })}</p>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted"><span>{t('Share of loaded total')}</span><span>{standing.share === null ? t('Unavailable') : format(standing.share) + '%'}</span></div>
      {standing.share !== null && <progress aria-label={label + ' — ' + t('Share of loaded total')} value={standing.share} max={100} className="mt-1 h-2 w-full accent-indigo-500" />}
      <p className="mt-2 text-xs text-muted">{t('Loaded repository average: {value}', { value: format(standing.average) })}</p>
    </>}
  </section>
}

export default function RepositoryDetail({ username, repository, repositories, truncated, onClose }: {
  username: string
  repository: DeveloperRepository
  repositories: DeveloperRepository[]
  truncated: boolean
  onClose: () => void
}) {
  const { t, number, date, known } = useLocale()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [now] = useState(() => new Date())
  const { health, stars, forks, issuesEnabled } = repositoryDetail(repository, repositories, now)
  const count = (value: number | null) => value === null ? t('Unavailable') : number(value)
  const stamp = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value)) ? date(value, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : t('Unavailable')
  const elapsed = (value: number | null) => value === null ? t('Unavailable') : t('{count} days', { count: number(value) })
  const metadata = [
    [t('Primary language'), repository.language ?? t('Not specified')],
    [t('Repository origin'), repository.fork ? t('Fork') : t('Original')],
    [t('Archive status'), repository.archived ? t('Archived') : t('Non-archived')],
    [t('Issues enabled'), issuesEnabled === null ? t('Unavailable') : issuesEnabled ? t('Yes') : t('No')],
    [t('Open issues + pull requests'), count(health.openItems)],
    [t('Repository age'), elapsed(health.age)],
    [t('Created'), stamp(repository.createdAt)],
    [t('Last updated'), stamp(repository.updatedAt)],
    [t('Last push'), stamp(health.pushAge === null ? null : repository.pushedAt)],
    [t('Days since last push'), elapsed(health.pushAge)],
  ]
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  return <dialog ref={dialog} aria-labelledby={title} onClose={onClose} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto rounded-2xl border border-border bg-surface text-content shadow-2xl backdrop:bg-black/50">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-surface p-4 sm:p-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-primary">{t('Repository details')}</p>
        <h2 id={title} className="mt-1 break-all text-lg font-bold sm:text-xl">{username}/{repository.name}</h2>
      </div>
      <button type="button" autoFocus aria-label={t('Close repository details')} onClick={() => dialog.current?.close()} className="shrink-0 rounded-lg border border-border p-2 hover:bg-surface-hover"><X size={20} /></button>
    </div>
    <div className="space-y-5 p-4 sm:p-5">
      <p className="break-words text-sm text-muted">{repository.description || t('No description provided.')}</p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <a href={'https://github.com/' + encodeURIComponent(username) + '/' + encodeURIComponent(repository.name)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary">{t('View on GitHub')} <ExternalLink size={15} /></a>
        <ReportExport create={() => repositoryDetailReport(username, repository, repositories, truncated)} />
      </div>
      <div>
        <h3 className="font-semibold">{t('Popularity within loaded repositories')}</h3>
        <p className="mt-1 text-xs text-muted">{t('Based on {count} loaded public repositories, including forks and archived projects. Ties share a rank.', { count: number(repositories.length) })} {truncated && t('Repository list is truncated.')}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <MetricCard label={t('Stars')} standing={stars} icon={Star} />
          <MetricCard label={t('Forks received')} standing={forks} icon={GitFork} />
        </div>
      </div>
      <RepositoryCommitTimeline key={username + "/" + repository.name} owner={username} name={repository.name} />
      <RepositoryReleaseAnalytics key={"releases:" + username + "/" + repository.name} owner={username} name={repository.name} />
      <RepositoryMetadataInsights key={"metadata:" + username + "/" + repository.name} owner={username} name={repository.name} />
      <RepositoryLanguageAnalytics key={"languages:" + username + "/" + repository.name} owner={username} name={repository.name} />
      <RepositoryWorkAnalytics key={"work:" + username + "/" + repository.name} owner={username} name={repository.name} />
      <section className="panel p-4">
        <h3 className="font-semibold">{t('Repository metadata')}</h3>
        <dl className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
          {metadata.map(([label, value]) => <div key={label} className="min-w-0 border-t border-border pt-2"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}
        </dl>
      </section>
      <section className="panel p-4">
        <h3 className="font-semibold">{t('Maintenance signals')}</h3>
        <p className="mt-2 text-sm"><span className="font-semibold">{known(health.status)}</span> · {health.score === null ? t('No maintenance score') : number(health.score) + '/100'}</p>
        {health.score !== null && <progress aria-label={t('Maintenance signals')} max={100} value={health.score} className="mt-2 h-2 w-full accent-indigo-500" />}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{health.recommendations.map(message => <li key={message}>{known(message)}</li>)}</ul>
        <p className="mt-3 text-xs text-muted">{t('Based on push freshness and description presence, not code quality. Open items combine issues and pull requests. Dates are UTC.')}</p>
      </section>
    </div>
  </dialog>
}

import { useLocale } from '../../i18n/useLocale'
import { Archive, BookOpen, GitFork, Star, Trophy, ExternalLink } from 'lucide-react'
import type { DeveloperRepository } from '../../types/github'
import { summarizeRepositories } from '../../utils/repositoryAnalytics'

export default function RepositorySummary({ username, repositories }: {
  username: string
  repositories: DeveloperRepository[]
}) {
  const { t, number } = useLocale()
  const totals = summarizeRepositories(repositories)
  const cards = [
    { label: t("Total stars"), value: totals.stars, icon: Star, color: 'text-amber-500', detail: t("Across loaded repositories") },
    { label: t("Total forks received"), value: totals.forks, icon: GitFork, color: 'text-violet-500', detail: t("Across loaded repositories") },
    { label: t("Original projects"), value: totals.original, icon: BookOpen, color: 'text-primary', detail: t('{count} forked projects', { count: number(totals.forked) }) },
    { label: t("Non-archived projects"), value: totals.active, icon: Archive, color: 'text-positive', detail: t('{count} archived projects', { count: number(totals.archived) }) },
  ]
  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={t("Repository totals")}>
        {cards.map(({ label, value, icon: Icon, color, detail }) => (
          <article key={label} className="panel p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-muted">{label}</span>
              <Icon size={21} className={color} />
            </div>
            <p className="mt-4 text-3xl font-bold tabular-nums">{number(value)}</p>
            <p className="mt-2 text-xs text-muted">{detail}</p>
          </article>
        ))}
      </section>
      <section className="panel flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <div className="rounded-xl bg-amber-500/10 p-3 text-amber-500"><Trophy size={24} /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm text-muted">{t("Most starred repository")}</h2>
          {totals.top ? (
            <a className="mt-1 inline-flex max-w-full items-center gap-2 break-all font-semibold text-primary hover:underline"
              href={`https://github.com/${encodeURIComponent(username)}/${encodeURIComponent(totals.top.name)}`}
              target="_blank" rel="noreferrer">
              {totals.top.name} <ExternalLink size={14} className="shrink-0" />
            </a>
          ) : <p className="mt-1 font-medium">{t("No public repositories")}</p>}
        </div>
        {totals.top && <div className="flex items-center gap-2 text-sm font-semibold"><Star size={17} className="text-amber-500" />{t('{count} stars', { count: number(totals.top.stars) })}</div>}
      </section>
    </>
  )
}

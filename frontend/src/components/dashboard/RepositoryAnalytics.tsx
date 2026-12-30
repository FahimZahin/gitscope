import { useLocale } from '../../i18n/useLocale'
import RepositoryHealth from './RepositoryHealth'
import ReportExport from '../ui/ReportExport'
import { repositoryReport } from '../../utils/analyticsReports'
import { useRepositories } from '../../hooks/useRepositories'
import LanguageChart from './LanguageChart'
import RepositoryList from './RepositoryList'
import RepositorySummary from './RepositorySummary'
import RepositoryTimeline from './RepositoryTimeline'

export default function RepositoryAnalytics({ username, view }: {
  username: string
  view: 'overview' | 'repositories' | 'languages' | 'health'
}) {
  const { t } = useLocale()
  const { data, error, retry } = useRepositories(username)

  if (error) {
    return (
      <section role="alert" className="panel p-6">
        <h2 className="font-semibold">{t("Repository analytics unavailable")}</h2>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <button type="button" onClick={retry} className="mt-4 text-sm font-semibold text-primary hover:underline">
          {t("Retry repositories")}
        </button>
      </section>
    )
  }

  if (!data) {
    return <section role="status" className="panel p-6 text-sm text-muted">{t("Loading public repositories…")}</section>
  }

  if (view === 'health') return <RepositoryHealth username={username} data={data} />

  return (
    <section className="space-y-5" aria-label={t("Live repository analytics")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
        <h2 className="text-lg font-semibold">{t("Live repository analytics")}</h2>
        <p className="mt-1 text-sm text-muted">
          {data.truncated
            ? t("Showing up to the 300 most recently updated public repositories. Statistics cover only loaded repositories.")
            : t("Statistics cover all loaded public repositories, including forks and archived projects.")}
        </p>
        <p className="mt-1 text-xs text-muted">{view === 'languages' ? t('Export includes all loaded language groups.') : t('Export includes all loaded repositories, regardless of list filters.')}</p>
        </div>
        <ReportExport create={() => repositoryReport(username, data, view === 'languages')} />
      </div>

      {view !== 'languages' && (
        <RepositorySummary username={username} repositories={data.repositories} />
      )}

      {view === 'repositories' && <RepositoryTimeline repositories={data.repositories} />}

      {view === 'overview' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <LanguageChart repositories={data.repositories} />
          <div className="min-w-0 xl:col-span-2">
            <RepositoryList username={username} repositories={data.repositories} />
          </div>
        </div>
      ) : view === 'languages' ? (
        <LanguageChart repositories={data.repositories} />
      ) : (
        <RepositoryList username={username} repositories={data.repositories} />
      )}
    </section>
  )
}

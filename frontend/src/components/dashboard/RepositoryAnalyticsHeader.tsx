import { useLocale } from '../../i18n/useLocale'
import type { RepositoryOverview } from '../../types/github'
import ReportExport from '../ui/ReportExport'
import { repositoryReport } from '../../utils/analyticsReports'

export default function RepositoryAnalyticsHeader({ username, data, languagesOnly = false }: {
  username: string
  data: RepositoryOverview
  languagesOnly?: boolean
}) {
  const { t } = useLocale()
  return <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h2 className="text-lg font-semibold">{t('Live repository analytics')}</h2>
      <p className="mt-1 text-sm text-muted">{data.truncated
        ? t('Showing up to the 300 most recently updated public repositories. Statistics cover only loaded repositories.')
        : t('Statistics cover all loaded public repositories, including forks and archived projects.')}</p>
      <p className="mt-1 text-xs text-muted">{languagesOnly ? t('Export includes all loaded language groups.') : t('Export includes all loaded repositories, regardless of list filters.')}</p>
    </div>
    <ReportExport create={() => repositoryReport(username, data, languagesOnly)} />
  </div>
}

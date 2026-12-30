import { useLocale } from '../../i18n/useLocale'
import { useContributions } from '../../hooks/useContributions'
import ReportExport from '../ui/ReportExport'
import { contributionReport } from '../../utils/analyticsReports'
import ContributionHeatmap from './ContributionHeatmap'
import DeveloperInsights from './DeveloperInsights'

export default function ContributionAnalytics({ username, view = 'calendar' }: { username: string; view?: 'calendar' | 'insights' }) {
  const { t } = useLocale()
  const { data, error, retry } = useContributions(username)
  return (
    <div className="mb-6">
      {error ? (
        <section role="alert" className="panel p-6">
          <h2 className="font-semibold">{t("Contribution analytics unavailable")}</h2>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <button type="button" onClick={retry} className="mt-4 text-sm font-semibold text-primary hover:underline">{t("Retry contributions")}</button>
        </section>
      ) : data ? (view === 'insights' ? <DeveloperInsights username={username} calendar={data} /> : (
        <>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <span className="text-sm text-muted">{t("Export all reported contribution days")}</span>
            <ReportExport create={() => contributionReport(username, data)} privateData />
          </div>
          <ContributionHeatmap key={data.days.at(-1)?.date} calendar={data} />
        </>
      )) : (
        <section role="status" className="panel p-6 text-sm text-muted">{t("Loading GitHub contribution calendar…")}</section>
      )}
    </div>
  )
}

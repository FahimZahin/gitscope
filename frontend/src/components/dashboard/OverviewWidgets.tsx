import { Fragment, lazy } from 'react'
import { useLocale } from '../../i18n/useLocale'
import type { DeveloperProfile } from '../../types/github'
import { useRepositories } from '../../hooks/useRepositories'
import {
  defaultOverviewLayout, isRepositoryWidget, pairRepositoryWidgets, visibleOverviewWidgets,
  type OverviewLayout, type WidgetId,
} from '../../utils/dashboardLayout'
import LazyPanel from '../ui/LazyPanel'
import StatsGrid from './StatsGrid'
import RepositoryAnalyticsHeader from './RepositoryAnalyticsHeader'
import RepositorySummary from './RepositorySummary'
import LanguageChart from './LanguageChart'
import RepositoryList from './RepositoryList'

const ContributionAnalytics = lazy(() => import('./ContributionAnalytics'))

export default function OverviewWidgets({ profile, layout, onRestore }: {
  profile: DeveloperProfile
  layout: OverviewLayout
  onRestore: (layout: OverviewLayout) => void
}) {
  const { t } = useLocale()
  const widgets = visibleOverviewWidgets(layout)
  const firstRepository = widgets.find(isRepositoryWidget)
  const paired = pairRepositoryWidgets(widgets)
  // One shared request for all visible repository widgets. No request when all three are hidden.
  const { data, error, retry } = useRepositories(profile.username, firstRepository !== undefined)

  if (widgets.length === 0) return <section className="panel p-6 text-center">
    <h2 className="font-semibold">{t('No analytics widgets visible')}</h2>
    <p className="mt-2 text-sm text-muted">{t('Use Customize dashboard to show widgets again, or restore the default layout.')}</p>
    <button type="button" onClick={() => onRestore(defaultOverviewLayout())} className="mt-4 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary">{t('Restore default layout')}</button>
  </section>

  function content(id: WidgetId) {
    if (id === 'profileStats') return <StatsGrid profile={profile} />
    if (id === 'contributions') return <LazyPanel><ContributionAnalytics username={profile.username} /></LazyPanel>
    if (!data || error) return null
    if (id === 'repositoryTotals') return <div className="space-y-5"><RepositorySummary username={profile.username} repositories={data.repositories} /></div>
    if (id === 'languages') return <LanguageChart repositories={data.repositories} />
    return <RepositoryList username={profile.username} repositories={data.repositories} truncated={data.truncated} />
  }

  return <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-3" data-testid="overview-widgets">
    {widgets.map(id => {
      const repo = isRepositoryWidget(id)
      const span = paired && !error && data && (id === 'languages' || id === 'repositoryList')
        ? id === 'languages' ? 'xl:col-span-1' : 'xl:col-span-2' : 'xl:col-span-3'
      return <Fragment key={id}>
        {id === firstRepository && <div className="min-w-0 xl:col-span-3">
          {error ? <section role="alert" className="panel p-6">
            <h2 className="font-semibold">{t('Repository analytics unavailable')}</h2>
            <p className="mt-2 text-sm text-muted">{error}</p>
            <button type="button" onClick={retry} className="mt-4 text-sm font-semibold text-primary hover:underline">{t('Retry repositories')}</button>
          </section> : data ? <RepositoryAnalyticsHeader username={profile.username} data={data} /> :
            <section role="status" className="panel p-6 text-sm text-muted">{t('Loading public repositories…')}</section>}
        </div>}
        {(!repo || (data && !error)) && <div data-widget-id={id} className={'min-w-0 ' + span}>{content(id)}</div>}
      </Fragment>
    })}
  </div>
}

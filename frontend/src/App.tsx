import { useLocale } from './i18n/useLocale'
import { lazy, useState } from 'react'
import { History, Radio, Trash2 } from 'lucide-react'

import DashboardLayout, { type DashboardPage } from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import OverviewCustomizer from './components/dashboard/OverviewCustomizer'
import { useOverviewLayout } from './hooks/useOverviewLayout'
import ProfileSkeleton from './components/dashboard/ProfileSkeleton'
import ProfileError from './components/dashboard/ProfileError'
import { useDeveloperProfile } from './hooks/useDeveloperProfile'
import { useAuthSession } from './hooks/useAuthSession'
import { usePwa } from './hooks/usePwa'
import { useSavedProfiles } from './hooks/useSavedProfiles'
import LazyPanel from './components/ui/LazyPanel'

const OverviewWidgets = lazy(() => import('./components/dashboard/OverviewWidgets'))
const ContributionAnalytics = lazy(() => import('./components/dashboard/ContributionAnalytics'))
const CommitActivityAnalytics = lazy(() => import('./components/dashboard/CommitActivityAnalytics'))
const DeveloperComparison = lazy(() => import('./components/dashboard/DeveloperComparison'))
const DeveloperLeaderboard = lazy(() => import('./components/dashboard/DeveloperLeaderboard'))
const SavedProfiles = lazy(() => import('./components/dashboard/SavedProfiles'))
const RepositoryAnalytics = lazy(() => import('./components/dashboard/RepositoryAnalytics'))
const AnalyticsHistory = lazy(() => import('./components/dashboard/AnalyticsHistory'))
const OrganizationAnalytics = lazy(() => import('./components/dashboard/OrganizationAnalytics'))
const Recommendations = lazy(() => import('./components/dashboard/Recommendations'))
const RepositoryMonitor = lazy(() => import('./components/dashboard/RepositoryMonitor'))
const DeveloperPortfolio = lazy(() => import('./components/dashboard/DeveloperPortfolio'))
const AccountSettings = lazy(() => import('./components/dashboard/AccountSettings'))

function App() {
  const { t } = useLocale()
  const [active, setActive] = useState<DashboardPage>('Overview')
  const [comparisonSeed, setComparisonSeed] = useState<[string, string] | null>(null)
  const auth = useAuthSession()
  const pwa = usePwa()
  const overview = useOverviewLayout()
  const savedProfiles = useSavedProfiles(auth.session)
  const {
    username,
    profile,
    error,
    history,
    loading,
    searchDeveloper,
    retry,
    goHome,
    clearHistory,
  } = useDeveloperProfile()

  function navigate(page: DashboardPage) {
    if (page !== 'Compare') setComparisonSeed(null)
    setActive(page)
  }

  function openSavedProfile(value: string) {
    searchDeveloper(value)
    navigate('Overview')
  }

  function compareSavedProfiles(names: [string, string]) {
    setComparisonSeed(names)
    setActive('Compare')
  }

  return (
    <DashboardLayout
      active={active}
      onNavigate={navigate}
      themeControl={<ThemeToggle />}
      onSearch={searchDeveloper}
      auth={auth}
    >
      {!pwa.online && <p role="status" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-amber-600 dark:text-amber-400">{t("You are offline. Live analytics and account actions need a connection.")}</p>}
      {savedProfiles.warning && <p role="alert" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-amber-600 dark:text-amber-400">{savedProfiles.warning}</p>}

      {auth.error && <p role="alert" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-red-500">{auth.error}</p>}
      {auth.notice && <p role="status" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-muted">{auth.notice}</p>}
      {active === 'Repository monitor' ? (
        <LazyPanel key="RepositoryMonitor"><RepositoryMonitor session={auth.session} initialUsername={profile?.username ?? username} /></LazyPanel>
      ) : active === 'Organizations' ? (
        <LazyPanel key="OrganizationAnalytics"><OrganizationAnalytics onOpen={openSavedProfile} onCompare={compareSavedProfiles} /></LazyPanel>
      ) : active === 'Settings' ? (
        <LazyPanel key="AccountSettings"><AccountSettings auth={auth} onMyProfile={openSavedProfile} pwa={pwa} /></LazyPanel>
      ) : active === 'Saved profiles' ? (
        <LazyPanel key="SavedProfiles"><SavedProfiles profiles={savedProfiles.profiles} storageLabel={savedProfiles.storageLabel} accountMode={savedProfiles.accountMode} ready={savedProfiles.ready} loading={savedProfiles.loading} onRefresh={savedProfiles.refresh} onOpen={openSavedProfile} onRemove={savedProfiles.remove} onCompare={compareSavedProfiles} /></LazyPanel>
      ) : active === 'Analytics history' ? (
        <LazyPanel key="AnalyticsHistory"><AnalyticsHistory session={auth.session} initialUsername={profile?.username ?? username} /></LazyPanel>
      ) : active === 'Leaderboard' ? (
        <LazyPanel key="DeveloperLeaderboard"><DeveloperLeaderboard initialUsername={profile?.username ?? username} saved={savedProfiles.profiles} onOpen={openSavedProfile} /></LazyPanel>
      ) : active === 'Compare' ? (
        <LazyPanel key="DeveloperComparison"><DeveloperComparison initialUsername={comparisonSeed?.[0] ?? profile?.username ?? username} initialOpponent={comparisonSeed?.[1]}
          isSaved={savedProfiles.isSaved} onToggleSave={savedProfiles.toggle} bookmarksDisabled={!savedProfiles.ready} /></LazyPanel>
      ) : (
        <>
          {history.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <span className="mr-2 flex items-center gap-2 text-xs font-medium text-muted">
                <History size={15} />
                {t("Recent searches")}
              </span>

              {history.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => searchDeveloper(item)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    item.toLowerCase() === username.toLowerCase()
                      ? 'border-primary/30 bg-primary-soft text-primary'
                      : 'border-border bg-surface text-muted hover:text-content'
                  }`}
                >
                  @{item}
                </button>
              ))}

              <button
                type="button"
                onClick={clearHistory}
                aria-label={t("Clear recent searches")}
                title={t("Clear recent searches")}
                className="rounded-lg p-2 text-muted hover:bg-red-500/10 hover:text-red-500"
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}

          {active === 'Overview' && <OverviewCustomizer layout={overview.layout} onChange={overview.update} storageFailed={overview.storageFailed} />}

          {loading && <ProfileSkeleton />}

          {error && (
            <ProfileError
              status={error.status}
              message={error.message}
              retryAt={error.retryAt}
              rateLimitSource={error.rateLimitSource}
              canSignIn={auth.session?.configured === true && !auth.session.authenticated}
              username={username}
              onRetry={retry}
              onHome={() => auth.session?.username ? searchDeveloper(auth.session.username) : goHome()}
            />
          )}

          {profile && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-positive">
                  <Radio size={15} />
                  {t("Live GitHub profile")}
                </div>

                <button
                  type="button"
                  onClick={retry}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t("Reload profile")}
                </button>
              </div>

              <ProfileCard profile={profile} saved={savedProfiles.isSaved(profile.username)} bookmarksDisabled={!savedProfiles.ready} onToggleSave={() => savedProfiles.toggle(profile)} />

              {active === 'Overview' && <LazyPanel key={profile.username}><OverviewWidgets key={profile.username} profile={profile} layout={overview.layout} onRestore={overview.update} /></LazyPanel>}

              {(active === 'Contributions' || active === 'Developer insights') && (
                <LazyPanel key="ContributionAnalytics"><ContributionAnalytics key={`contributions-${profile.username}`} username={profile.username} view={active === 'Developer insights' ? 'insights' : 'calendar'} /></LazyPanel>
              )}

              {active === 'Contributions' && (
                <LazyPanel key="CommitActivityAnalytics"><CommitActivityAnalytics key={`commits-${profile.username}`} username={profile.username} /></LazyPanel>
              )}

              {active === 'Recommendations' && <LazyPanel key="Recommendations"><Recommendations key={profile.username + ':' + (auth.session?.authenticated ? 'signed-in' : 'anonymous')} username={profile.username} session={auth.session} /></LazyPanel>}

              {active === 'Portfolio' && <LazyPanel key="DeveloperPortfolio"><DeveloperPortfolio key={profile.username} profile={profile} /></LazyPanel>}

              {active !== 'Overview' && active !== 'Contributions' && active !== 'Developer insights' && active !== 'Recommendations' && active !== 'Portfolio' && (
                <LazyPanel key="RepositoryAnalytics"><RepositoryAnalytics
                  key={`repositories-${profile.username}`}
                  username={profile.username}
                  view={active === 'Repositories' ? 'repositories' : active === 'Languages' ? 'languages' : active === 'Repository health' ? 'health' : 'overview'}
                /></LazyPanel>
              )}
            </>
          )}

        </>
      )}

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border py-6 text-xs text-muted">
        <span>{t("GitScope Developer Analytics")}</span>

        <a
          href="https://github.com/FahimZahin/gitscope"
          target="_blank"
          rel="noreferrer"
          className="hover:text-primary"
        >
          {t("View source on GitHub")}
        </a>
      </footer>
    </DashboardLayout>
  )
}

export default App
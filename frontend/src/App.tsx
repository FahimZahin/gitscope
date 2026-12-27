import { useState } from 'react'
import { History, Radio, Trash2 } from 'lucide-react'

import DashboardLayout, { type DashboardPage } from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import StatsGrid from './components/dashboard/StatsGrid'
import ContributionAnalytics from './components/dashboard/ContributionAnalytics'
import CommitActivityAnalytics from './components/dashboard/CommitActivityAnalytics'
import DeveloperComparison from './components/dashboard/DeveloperComparison'
import SavedProfiles from './components/dashboard/SavedProfiles'
import RepositoryAnalytics from './components/dashboard/RepositoryAnalytics'
import ProfileSkeleton from './components/dashboard/ProfileSkeleton'
import ProfileError from './components/dashboard/ProfileError'
import { useDeveloperProfile } from './hooks/useDeveloperProfile'
import AnalyticsHistory from './components/dashboard/AnalyticsHistory'
import AccountSettings from './components/dashboard/AccountSettings'
import { useAuthSession } from './hooks/useAuthSession'
import { useSavedProfiles } from './hooks/useSavedProfiles'

function App() {
  const [active, setActive] = useState<DashboardPage>('Overview')
  const [comparisonSeed, setComparisonSeed] = useState<[string, string] | null>(null)
  const auth = useAuthSession()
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
      {savedProfiles.warning && <p role="alert" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-amber-600 dark:text-amber-400">{savedProfiles.warning}</p>}

      {auth.error && <p role="alert" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-red-500">{auth.error}</p>}
      {auth.notice && <p role="status" className="mb-4 rounded-xl border border-border bg-surface p-3 text-sm text-muted">{auth.notice}</p>}
      {active === 'Settings' ? (
        <AccountSettings auth={auth} onMyProfile={openSavedProfile} />
      ) : active === 'Saved profiles' ? (
        <SavedProfiles profiles={savedProfiles.profiles} storageLabel={savedProfiles.storageLabel} accountMode={savedProfiles.accountMode} ready={savedProfiles.ready} loading={savedProfiles.loading} onRefresh={savedProfiles.refresh} onOpen={openSavedProfile} onRemove={savedProfiles.remove} onCompare={compareSavedProfiles} />
      ) : active === 'Analytics history' ? (
        <AnalyticsHistory session={auth.session} initialUsername={profile?.username ?? username} />
      ) : active === 'Compare' ? (
        <DeveloperComparison initialUsername={comparisonSeed?.[0] ?? profile?.username ?? username} initialOpponent={comparisonSeed?.[1]}
          isSaved={savedProfiles.isSaved} onToggleSave={savedProfiles.toggle} bookmarksDisabled={!savedProfiles.ready} />
      ) : (
        <>
          {history.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <span className="mr-2 flex items-center gap-2 text-xs font-medium text-muted">
                <History size={15} />
                Recent searches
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
                aria-label="Clear recent searches"
                title="Clear recent searches"
                className="rounded-lg p-2 text-muted hover:bg-red-500/10 hover:text-red-500"
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}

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
                  Live GitHub profile
                </div>

                <button
                  type="button"
                  onClick={retry}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Reload profile
                </button>
              </div>

              <ProfileCard profile={profile} saved={savedProfiles.isSaved(profile.username)} bookmarksDisabled={!savedProfiles.ready} onToggleSave={() => savedProfiles.toggle(profile)} />

              {active === 'Overview' && <StatsGrid profile={profile} />}

              {(active === 'Overview' || active === 'Contributions') && (
                <ContributionAnalytics key={`contributions-${profile.username}`} username={profile.username} />
              )}

              {active === 'Contributions' && (
                <CommitActivityAnalytics key={`commits-${profile.username}`} username={profile.username} />
              )}

              {active !== 'Contributions' && (
                <RepositoryAnalytics
                  key={`repositories-${profile.username}`}
                  username={profile.username}
                  view={active === 'Repositories' ? 'repositories' : active === 'Languages' ? 'languages' : 'overview'}
                />
              )}
            </>
          )}

        </>
      )}

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border py-6 text-xs text-muted">
        <span>GitScope Developer Analytics</span>

        <a
          href="https://github.com/FahimZahin/gitscope"
          target="_blank"
          rel="noreferrer"
          className="hover:text-primary"
        >
          View source on GitHub
        </a>
      </footer>
    </DashboardLayout>
  )
}

export default App
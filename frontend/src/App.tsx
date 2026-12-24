import { useState } from 'react'
import { History, Radio, Trash2, FlaskConical } from 'lucide-react'

import DashboardLayout, { type DashboardPage } from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import StatsGrid from './components/dashboard/StatsGrid'
import ActivityChart from './components/dashboard/ActivityChart'
import RepositoryAnalytics from './components/dashboard/RepositoryAnalytics'
import ProfileSkeleton from './components/dashboard/ProfileSkeleton'
import ProfileError from './components/dashboard/ProfileError'
import { useDeveloperProfile } from './hooks/useDeveloperProfile'

function App() {
  const [active, setActive] = useState<DashboardPage>('Overview')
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

  return (
    <DashboardLayout
      active={active}
      onNavigate={setActive}
      themeControl={<ThemeToggle />}
      onSearch={searchDeveloper}
    >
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
          username={username}
          onRetry={retry}
          onHome={goHome}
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

          <ProfileCard profile={profile} />

          {active === 'Overview' && (
            <>
              <StatsGrid profile={profile} />

              <div className="mb-5 mt-8 flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-semibold">
                  Contribution preview
                </h2>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <FlaskConical size={13} />
                  Sample data
                </span>
              </div>

              <p className="mb-5 text-sm text-muted">
                This chart uses demonstration data independent of the selected developer.
              </p>

              <div className="mb-8">
                <ActivityChart />
              </div>
            </>
          )}

          <RepositoryAnalytics
            key={profile.username}
            username={profile.username}
            view={active === 'Repositories' ? 'repositories' : active === 'Languages' ? 'languages' : 'overview'}
          />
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
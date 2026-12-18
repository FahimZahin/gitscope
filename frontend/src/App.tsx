import { useEffect, useState } from 'react'
import DashboardLayout from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import StatsGrid from './components/dashboard/StatsGrid'
import ActivityChart from './components/dashboard/ActivityChart'
import LanguageChart from './components/dashboard/LanguageChart'
import RepositoryList from './components/dashboard/RepositoryList'
import { fetchDeveloperProfile } from './services/githubApi'
import type { DeveloperProfile } from './types/github'

function App() {
  const [username, setUsername] = useState('FahimZahin')
  const [profile, setProfile] = useState<DeveloperProfile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    fetchDeveloperProfile(username, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setProfile(data)
          setError('')
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Unable to load profile.',
          )
        }
      })

    return () => controller.abort()
  }, [username])

  function searchDeveloper(value: string) {
    if (value === username) return
    setProfile(null)
    setError('')
    setUsername(value)
  }

  return (
    <DashboardLayout
      themeControl={<ThemeToggle />}
      onSearch={searchDeveloper}
    >
      {error ? (
        <div role="alert" className="panel p-8 text-center">
          {error}
        </div>
      ) : profile ? (
        <>
          <ProfileCard profile={profile} />
          <StatsGrid profile={profile} />

          <div className="mb-5 rounded-xl border border-border bg-surface p-4 text-sm text-muted">
            The charts and repository list below contain independent sample
            data. Live repository analytics are coming in the next phases.
          </div>

          <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ActivityChart />
            </div>
            <LanguageChart />
          </div>

          <RepositoryList />
        </>
      ) : (
        <div className="panel p-8 text-center">
          Loading developer profile...
        </div>
      )}
    </DashboardLayout>
  )
}

export default App
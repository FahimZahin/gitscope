import DashboardLayout from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import StatsGrid from './components/dashboard/StatsGrid'
import ActivityChart from './components/dashboard/ActivityChart'
import LanguageChart from './components/dashboard/LanguageChart'
import RepositoryList from './components/dashboard/RepositoryList'
import { Info } from 'lucide-react'

function App() {
  return (
    <DashboardLayout themeControl={<ThemeToggle />}>
      <div className="mb-5 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm text-primary">
        <Info size={17} className="shrink-0" />
        <span>
          Preview mode. Analytics are displayed using sample data.
        </span>
      </div>

      <ProfileCard />

      <StatsGrid />

      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ActivityChart />
        </div>

        <LanguageChart />
      </div>

      <RepositoryList />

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
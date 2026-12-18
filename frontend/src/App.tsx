import LanguageChart from './components/dashboard/LanguageChart'
import ActivityChart from './components/dashboard/ActivityChart'
import DashboardLayout from './components/layout/DashboardLayout'
import ThemeToggle from './components/ui/ThemeToggle'
import ProfileCard from './components/dashboard/ProfileCard'
import StatsGrid from './components/dashboard/StatsGrid'

function App() {
  return (
    <DashboardLayout themeControl={<ThemeToggle />}>
      <div className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
        Preview mode - statistics and activity use sample data.
      </div>

      <ProfileCard />
      <StatsGrid />
      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ActivityChart />
        </div>

        <LanguageChart />
      </div>
    </DashboardLayout>
  )
}

export default App
import ThemeToggle from './components/ui/ThemeToggle'
import DashboardLayout from './components/layout/DashboardLayout'
import { BarChart3 } from 'lucide-react'

function App() {
  return (
    <DashboardLayout themeControl={<ThemeToggle />}>
      <section className="panel flex min-h-80 flex-col items-center justify-center p-8 text-center">
        <div className="mb-5 rounded-2xl bg-primary-soft p-4 text-primary">
          <BarChart3 size={36} />
        </div>

        <h2 className="text-2xl font-bold tracking-tight">
          Welcome to GitScope
        </h2>

        <p className="mt-3 max-w-md text-sm leading-6 text-muted">
          Your GitHub analytics workspace is ready. Search for a
          GitHub username above to open a developer profile.
        </p>
      </section>
    </DashboardLayout>
  )
}

export default App
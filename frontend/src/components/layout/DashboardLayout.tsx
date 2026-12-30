import { useLocale } from '../../i18n/useLocale'
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity,
  TrendingUp,
  Trophy,
  HeartPulse,
  BriefcaseBusiness,
  Bell,
  Sparkles,
  Building2,
  BarChart3,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Code2,
  LogIn,
  UserRound,
  GitCompare,
  GitFork,
  History,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react'

import type { AuthState } from '../../hooks/useAuthSession'
import { cn } from '../../utils/cn'
import { isValidUsername } from '../../utils/githubUsername'

const navigation = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Repositories', icon: GitFork },
  { name: 'Repository health', icon: HeartPulse },
  { name: 'Repository monitor', icon: Bell },
  { name: 'Organizations', icon: Building2 },
  { name: 'Contributions', icon: Activity },
  { name: 'Developer insights', icon: TrendingUp },
  { name: 'Recommendations', icon: Sparkles },
  { name: 'Portfolio', icon: BriefcaseBusiness },
  { name: 'Languages', icon: Code2 },
  { name: 'Compare', icon: GitCompare },
  { name: 'Leaderboard', icon: Trophy },
  { name: 'Saved profiles', icon: Bookmark },
  { name: 'Analytics history', icon: History },
  { name: 'Settings', icon: Settings },
] as const

export type DashboardPage = (typeof navigation)[number]['name']

type DashboardLayoutProps = {
  children: ReactNode
  active: DashboardPage
  onNavigate: (page: DashboardPage) => void
  themeControl?: ReactNode
  onSearch: (username: string) => void
  auth: AuthState
}

export default function DashboardLayout({
  children,
  active,
  onNavigate,
  themeControl,
  onSearch,
  auth,
}: DashboardLayoutProps) {
  const { t, language } = useLocale()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const value = username.trim()

    if (!isValidUsername(value)) {
      setError('Enter a valid GitHub username.')
      return
    }

    setError('')
    onSearch(value)
    onNavigate('Overview')
    setUsername('')
  }

  return (
    <div
      className="min-h-screen bg-background text-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setMobileOpen(false)
      }}
    >
      {mobileOpen && (
        <button
          aria-label={t("Close navigation")}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="dashboard-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col',
          'border-r border-border bg-surface transition-all duration-200',
          mobileOpen ? 'translate-x-0 visible' : '-translate-x-full invisible',
          'lg:visible lg:translate-x-0',
          collapsed ? 'lg:w-20' : 'lg:w-64',
        )}
      >
        <div className="flex h-20 items-center gap-3 px-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <BarChart3 size={23} />
          </div>

          <span
            className={cn(
              'text-xl font-bold tracking-tight',
              collapsed && 'lg:hidden',
            )}
          >
            GitScope
          </span>

          <button
            onClick={() => setMobileOpen(false)}
            className="ml-auto lg:hidden"
            aria-label={t("Close menu")}
          >
            <X size={21} />
          </button>
        </div>

        <div className="mx-5 border-t border-border" />

        <nav
          aria-label={t("Dashboard navigation")}
          className="flex-1 space-y-1 overflow-y-auto p-3 pt-6"
        >
          {navigation.map((item) => {
            const Icon = item.icon
            const selected = active === item.name

            return (
              <button
                key={item.name}
                title={t(item.name)}
                aria-label={t(item.name)}
                aria-current={selected ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.name)
                  setMobileOpen(false)
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-4 py-3',
                  'text-sm font-medium transition-colors',
                  collapsed && 'lg:justify-center lg:px-2',
                  selected
                    ? 'bg-primary-soft text-primary'
                    : 'text-muted hover:bg-surface-hover hover:text-content',
                )}
              >
                <Icon size={19} />
                <span className={collapsed ? 'lg:hidden' : ''}>
                  {t(item.name)}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-border p-3">
          <button
            onClick={() => { onNavigate('Settings'); setMobileOpen(false) }}
            aria-label={t("Account settings")}
            className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface-hover"
          >
            {auth.session?.avatarUrl ? (
              <img src={auth.session.avatarUrl} alt="" className="size-10 shrink-0 rounded-full" referrerPolicy="no-referrer" />
            ) : <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><UserRound size={20} /></div>}
            <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
              <div className="truncate text-sm font-semibold">{auth.session?.username ?? t('GitHub account')}</div>
              <div className="text-xs text-muted">{auth.session?.authenticated ? t('Signed in') : auth.session?.mode === 'local' ? t('Local CLI mode') : t('Account settings')}</div>
            </div>
          </button>

          <button
            aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
            onClick={() => setCollapsed(!collapsed)}
            className="mt-2 hidden w-full items-center justify-center gap-2 rounded-lg p-2 text-sm text-muted hover:bg-surface-hover lg:flex"
          >
            {collapsed ? (
              <ChevronRight size={18} />
            ) : (
              <>
                <ChevronLeft size={18} />
                {t("Collapse sidebar")}
              </>
            )}
          </button>
        </div>
      </aside>

      <div
        className={cn(
          'transition-all duration-200',
          collapsed ? 'lg:ml-20' : 'lg:ml-64',
        )}
      >
        <header className="sticky top-0 z-20 flex min-h-20 items-center gap-4 border-b border-border bg-surface px-4 sm:px-8">
          <button
            className="lg:hidden"
            aria-label={t("Open menu")}
            aria-controls="dashboard-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={22} />
          </button>

          <form
            className="relative min-w-0 max-w-lg flex-1"
            onSubmit={handleSearch}
          >
            <Search
              size={18}
              className="absolute top-3 left-3 text-muted"
            />

            <input
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                setError('')
              }}
              aria-label={t("GitHub username")}
              placeholder={t("Search GitHub username...")}
              className="h-11 w-full rounded-xl border border-border bg-background pr-12 pl-10 text-sm text-content placeholder:text-muted"
            />

            <button
              type="submit"
              aria-label={t("Search developer")}
              className="absolute top-1.5 right-1.5 rounded-lg bg-primary-soft p-2 text-primary"
            >
              <Search size={16} />
            </button>

            {error && (
              <p
                role="alert"
                className="absolute top-12 rounded-lg border border-border bg-surface p-3 text-xs text-red-500 shadow-lg"
              >
                {error && t('Enter a valid GitHub username.')}
              </p>
            )}
          </form>

          <div className="ml-auto flex items-center gap-3">
            {themeControl}

            {auth.session?.configured && !auth.session.authenticated ? (
              <a href="/api/auth/github/login" aria-label={t("Sign in with GitHub")} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white">
                <LogIn size={18} /><span className="hidden sm:inline">{t("Sign in")}</span>
              </a>
            ) : (
              <button onClick={() => onNavigate('Settings')} aria-label={t("Account settings")} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                {auth.session?.avatarUrl ? <img className="size-10 rounded-full" src={auth.session.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <UserRound size={20} />}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] p-4 sm:p-8">
          <div className="mb-7">
            <p className="mb-2 text-xs font-semibold tracking-widest text-primary uppercase">
              {t("Developer analytics")}
            </p>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t(active)}
            </h1>

            <p className="mt-2 text-sm text-muted">
              {active === 'Leaderboard' ? t("Rank a selected group of developers by a chosen GitHub metric.") : active === 'Portfolio' ? t("Build a downloadable developer portfolio from public GitHub data.") : active === 'Repository monitor' ? t("Track changes in public repositories and review saved alerts.") : active === 'Recommendations' ? t("Review practical portfolio maintenance suggestions and optional AI advice.") : active === 'Organizations' ? t("Explore public organizations, repository portfolios and visible members.") : active === 'Repository health' ? t("Review repository freshness, open work and maintenance signals.") : active === 'Developer insights' ? t("Explore contribution consistency, weekday patterns and monthly activity.") : active === 'Analytics history' ? t("Track the changes in saved developer metrics over time.") : active === 'Settings' ? t("Manage your GitHub connection.") : active === 'Compare' ? t("Explore two GitHub profiles side by side.") : active === 'Saved profiles' ? t("Open and compare bookmarked developers.") : t("Explore your GitHub activity and development progress.")}
            </p>
          </div>

          {language === 'bn' && !(['Overview', 'Repositories', 'Languages', 'Saved profiles', 'Settings'] as DashboardPage[]).includes(active) &&
            <p className="mb-4 text-xs text-muted">{t('Detailed analytics on this page are currently in English.')}</p>}
          {children}
        </main>
      </div>
    </div>
  )
}
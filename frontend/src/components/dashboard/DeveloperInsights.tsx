import { useMemo, useState } from 'react'
import { Activity, CalendarDays, Flame, TrendingUp } from 'lucide-react'
import type { ContributionCalendar } from '../../types/github'
import { buildDeveloperInsights, type InsightsRange } from '../../utils/developerInsights'
import { formatContributionDate } from '../../utils/contributionAnalytics'
import { developerInsightsReport } from '../../utils/analyticsReports'
import ReportExport from '../ui/ReportExport'

const ranges: { value: InsightsRange; label: string }[] = [
  { value: 30, label: '30 days' }, { value: 90, label: '90 days' }, { value: 'all', label: 'Full calendar' },
]
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const signed = (n: number) => (n > 0 ? '+' : '') + number(n)
const shortMonth = (month: string) => new Date(month + '-01T00:00:00Z').toLocaleDateString('en-US', {
  month: 'short', year: 'numeric', timeZone: 'UTC',
})

export default function DeveloperInsights({ username, calendar }: { username: string; calendar: ContributionCalendar }) {
  const [range, setRange] = useState<InsightsRange>(90)
  const insights = useMemo(() => buildDeveloperInsights(calendar, range), [calendar, range])
  if (!insights) return <section role="alert" className="panel p-6 text-sm text-muted">No valid contribution calendar is available.</section>
  const { trend } = insights
  const maxWeekday = Math.max(1, ...insights.weekdays.map(row => row.average ?? 0))
  const maxMonth = Math.max(1, ...insights.months.map(row => row.total ?? 0))
  const cards = [
    { title: 'Contributions', value: number(insights.total), detail: 'Reported in selected period', icon: Activity },
    { title: 'Active-day rate', value: insights.activeRate === null ? 'N/A' : number(insights.activeRate) + '%',
      detail: insights.activeDays + ' of ' + insights.reportedDays + ' reported days', icon: CalendarDays },
    { title: 'Current streak', value: insights.trailingStreak + ' days', detail: 'Ending on latest reported day · within range', icon: Flame },
    { title: 'Average per day', value: insights.average === null ? 'N/A' : number(insights.average), detail: 'Per reported day, including zeros', icon: TrendingUp },
  ]

  return (
    <section className="space-y-5" aria-label="Developer contribution insights">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Activity insights</h2>
          <p className="mt-1 text-sm text-muted">{formatContributionDate(insights.start)} – {formatContributionDate(insights.end)}</p>
        </div>
        <ReportExport create={() => developerInsightsReport(username, insights)} privateData />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Insight date range" className="flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1">
          {ranges.map(option => <button type="button" key={option.value} onClick={() => setRange(option.value)}
            aria-pressed={range === option.value}
            className={'rounded-lg px-3 py-2 text-xs font-semibold ' + (range === option.value ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-hover')}>
            {option.label}
          </button>)}
        </div>
        <p className="text-xs text-muted">Coverage: {insights.reportedDays}/{insights.expectedDays} days reported{insights.missingDays > 0 ? ' · ' + insights.missingDays + ' missing' : ''}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ title, value, detail, icon: Icon }) => (
          <article className="panel p-5" key={title}>
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium text-muted">{title}</h3><Icon size={19} className="text-primary" /></div>
            <p className="mt-3 text-2xl font-bold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted">{detail}</p>
          </article>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-5">
          <h3 className="font-semibold">Consistency and milestones</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="text-muted">Longest streak in range</dt><dd className="font-semibold">{insights.longestStreak} days</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="text-muted">Highest contribution day</dt><dd className="text-right font-semibold">{insights.bestDay ? number(insights.bestDay.count) + ' · ' + formatContributionDate(insights.bestDay.date) : 'No active days'}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="text-muted">Highest average weekday</dt><dd className="text-right font-semibold">{insights.peakWeekdays.length ? insights.peakWeekdays.join(', ') : 'No active weekdays'}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">Missing dates and zero-count days break observed streaks.</p>
        </section>
        <section className="panel p-5">
          <h3 className="font-semibold">Recent activity trend</h3>
          <p className="mt-1 text-xs text-muted">Latest four weeks vs previous four weeks, excluding the latest reported day.</p>
          {trend ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-surface-hover p-3"><p className="text-xs text-muted">Previous 28 days</p><p className="mt-1 text-xl font-bold tabular-nums">{number(trend.previousTotal)}</p><p className="mt-1 text-[11px] text-muted">{trend.previousStart} – {trend.previousEnd}</p></div>
                <div className="rounded-xl bg-primary-soft p-3"><p className="text-xs text-muted">Recent 28 days</p><p className="mt-1 text-xl font-bold tabular-nums text-primary">{number(trend.recentTotal)}</p><p className="mt-1 text-[11px] text-muted">{trend.recentStart} – {trend.recentEnd}</p></div>
              </div>
              <p className="mt-3 text-sm font-semibold">{signed(trend.difference)} contributions{trend.percentage === null ? ' · Percentage unavailable (zero baseline)' : ' · ' + signed(trend.percentage) + '%'}</p>
            </>
          ) : <p className="mt-4 text-sm text-muted">Comparison requires 56 consecutive reported days before the latest date. Select a longer range if available.</p>}
        </section>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel min-w-0 p-5">
          <h3 className="font-semibold">Activity by weekday</h3>
          <p className="mt-1 text-xs text-muted">Average contributions per reported occurrence of each weekday.</p>
          <div className="mt-4 space-y-3">
            {insights.weekdays.map(row => (
              <div key={row.name} className="grid grid-cols-[90px_minmax(0,1fr)_60px] items-center gap-2 text-xs">
                <span className="font-medium">{row.name}<span className="block text-[10px] font-normal text-muted">{row.reportedDays} reported days</span></span>
                <div className="h-2 rounded-full bg-surface-hover" aria-hidden="true"><div className="h-2 rounded-full bg-indigo-500" style={{ width: (row.average ?? 0) / maxWeekday * 100 + '%' }} /></div>
                <span className="text-right tabular-nums" title={row.total + ' contributions over ' + row.reportedDays + ' reported days'}>{row.average === null ? 'N/A' : number(row.average)}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">Weekdays with no observations are unavailable, not zero.</p>
        </section>
        <section className="panel min-w-0 p-5">
          <h3 className="font-semibold">Monthly activity</h3>
          <p className="mt-1 text-xs text-muted">Reported contributions; incomplete months are marked partial.</p>
          <div className="mt-4 space-y-3">
            {insights.months.map(row => (
              <div key={row.month}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium">{shortMonth(row.month)}</span>
                  <span className="text-muted">{row.reportedDays}/{row.expectedDays} days{row.complete ? '' : ' · Partial'} <strong className="ml-1 text-content tabular-nums">{row.total === null ? 'N/A' : number(row.total)}</strong></span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-surface-hover" aria-hidden="true"><div className={'h-2 rounded-full ' + (row.complete ? 'bg-indigo-500' : 'bg-indigo-400/50')} style={{ width: (row.total ?? 0) / maxMonth * 100 + '%' }} /></div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <p className="text-xs leading-relaxed text-muted">Insights use GitHub's reported contribution dates and UTC calendar grouping. The latest day may still change. Restricted contributions may be included; counts do not measure code quality, working hours, or developer productivity.</p>
    </section>
  )
}

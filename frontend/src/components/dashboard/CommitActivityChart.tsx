import ReportExport from '../ui/ReportExport'
import { commitReport } from '../../utils/analyticsReports'
import { useState } from 'react'
import { Activity, CalendarDays, GitCommitHorizontal, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import type { CommitActivity } from '../../types/github'
import { formatCommitMonth, summarizeCommitActivity } from '../../utils/commitAnalytics'

export default function CommitActivityChart({ username, activity }: { username: string; activity: CommitActivity }) {
  const [period, setPeriod] = useState(12)
  const reduceMotion = useReducedMotion()
  const rows = activity.months.slice(-period)
  const summary = summarizeCommitActivity(rows)
  const chartRows = rows.map((row) => ({ ...row, label: formatCommitMonth(row.month) + (row.partial ? '*' : '') }))
  const cards = [
    { label: 'Commit contributions', value: summary.total.toLocaleString('en-US'), detail: `Last ${period} calendar months`, icon: GitCommitHorizontal },
    { label: 'Active months', value: `${summary.activeMonths} / ${rows.length}`, detail: 'Months with tracked commits', icon: CalendarDays },
    { label: 'Monthly average', value: summary.average === null ? '—' : summary.average.toLocaleString('en-US', { maximumFractionDigits: 1 }), detail: 'Completed months only', icon: Activity },
    { label: 'Peak month', value: summary.peak?.commits.toLocaleString('en-US') ?? '0', detail: summary.peak ? formatCommitMonth(summary.peak.month) + (summary.peak.partial ? ' (to date)' : '') : 'No tracked commits', icon: TrendingUp },
  ]

  return (
    <section className="space-y-4" aria-label="Commit activity analytics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Commit activity</h2>
          <p className="mt-1 text-sm text-muted">GitHub-recognized commit contributions, grouped by UTC calendar month.</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
        <ReportExport create={() => commitReport(username, activity, period)} privateData />
        <div className="flex rounded-xl border border-border bg-surface p-1" aria-label="Commit activity period">
          {[3, 6, 12].map((months) => (
            <button key={months} type="button" aria-pressed={period === months}
              onClick={() => setPeriod(months)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === months ? 'bg-indigo-600 text-white' : 'text-muted hover:text-content'}`}>
              {months}M
            </button>
          ))}
        </div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, detail, icon: Icon }) => (
          <article key={label} className="panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-muted">{label}</h3>
              <Icon size={20} className="text-primary" />
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted">{detail}</p>
          </article>
        ))}
      </div>
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Monthly commit trend</h3>
            <p className="mt-1 text-sm text-muted">* Current month is incomplete; as of {new Date(activity.asOf).toLocaleString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })} UTC.</p>
          </div>
          {summary.change !== null && summary.lastComplete && summary.previousComplete && (
            <div className="rounded-xl border border-border bg-background px-4 py-3">
              <p className="text-xs text-muted">{formatCommitMonth(summary.lastComplete.month)} vs {formatCommitMonth(summary.previousComplete.month)}</p>
              <p className={`mt-1 font-semibold ${summary.change > 0 ? 'text-positive' : summary.change < 0 ? 'text-amber-600 dark:text-amber-400' : 'text-muted'}`}>
                {summary.change > 0 ? '+' : ''}{summary.change.toLocaleString('en-US')} commits
              </p>
            </div>
          )}
        </div>
        {summary.total === 0 && <p className="mt-4 text-sm text-muted">No visible commit contributions in this period.</p>}
        <div className="mt-4 h-64 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 10, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
              <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'var(--chart-grid)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
              <Bar dataKey="commits" name="Commit contributions" radius={[4, 4, 0, 0]} isAnimationActive={!reduceMotion}>
                {chartRows.map((row) => <Cell key={row.month} fill={row.partial ? '#a5b4fc' : '#6366f1'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
          <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-indigo-500" /> Completed month</span>
          <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-indigo-300" /> Month to date</span>
        </div>
        <details className="mt-4 text-sm text-muted">
          <summary className="cursor-pointer">View monthly counts</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-border">
                <th scope="col" className="py-2 pr-3">Month (UTC)</th>
                <th scope="col" className="py-2 pr-3 text-right">Commits</th>
                <th scope="col" className="py-2 text-right">Repositories committed to</th>
              </tr></thead>
              <tbody>{[...chartRows].reverse().map((row) => (
                <tr key={row.month} className="border-b border-border">
                  <td className="py-2 pr-3">{row.label}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{row.commits.toLocaleString('en-US')}</td>
                  <td className="py-2 text-right tabular-nums">{row.repositories.toLocaleString('en-US')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </details>
        <p className="mt-4 text-xs text-muted">These counts reflect contributions visible to the authenticated GitHub account, not every Git commit in every branch. {summary.restricted > 0 ? `${summary.restricted.toLocaleString('en-US')} restricted contributions were reported separately; their types are unknown and are not added to commit counts. ` : ''}Repository counts are monthly, not unique across the entire period.</p>
      </section>
    </section>
  )
}

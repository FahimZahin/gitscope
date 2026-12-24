import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import type { DeveloperRepository } from '../../types/github'
import { buildRepositoryTimeline } from '../../utils/repositoryAnalytics'

export default function RepositoryTimeline({ repositories }: { repositories: DeveloperRepository[] }) {
  const [period, setPeriod] = useState(12)
  const reducedMotion = useReducedMotion()
  const rows = buildRepositoryTimeline(repositories, period)
  return (
    <section className="panel min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Repository timeline</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">Creation and most recent update dates of loaded repositories, grouped by UTC month. This is not commit history.</p>
        </div>
        <div className="flex rounded-xl border border-border bg-background p-1">
          {[3, 6, 12].map((months) => (
            <button type="button" key={months} aria-pressed={period === months}
              onClick={() => setPeriod(months)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === months ? 'bg-indigo-600 text-white' : 'text-muted hover:text-content'}`}>
              {months}M
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-5 text-xs text-muted">
        <span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-indigo-500" />Created</span>
        <span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-emerald-500" />Last updated</span>
      </div>
      <div className="mt-4 h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
            <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
            <Bar dataKey="created" name="Created" fill="#6366f1" radius={[4, 4, 0, 0]} isAnimationActive={!reducedMotion} />
            <Bar dataKey="lastUpdated" name="Last updated" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={!reducedMotion} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-4 text-xs text-muted">
        <summary className="cursor-pointer">View monthly counts</summary>
        <table className="mt-3 w-full text-left">
          <thead><tr><th>Month (UTC)</th><th>Created</th><th>Last updated</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.month}><td className="py-1">{row.label}</td><td>{row.created}</td><td>{row.lastUpdated}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  )
}

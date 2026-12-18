import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { activityData } from '../../data/mockAnalytics'
import { useReducedMotion } from 'motion/react'

export default function ActivityChart() {
  const [period, setPeriod] = useState(12)
  const reduceMotion = useReducedMotion()

  const data = activityData.slice(-period)

  const totalCommits = data.reduce(
    (sum, item) => sum + item.commits,
    0,
  )

  const totalPRs = data.reduce(
    (sum, item) => sum + item.pullRequests,
    0,
  )

  return (
    <section className="panel min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Contribution activity
          </h2>

          <p className="mt-1 text-sm text-muted">
            Commits and pull requests
          </p>
        </div>

        <div className="flex rounded-xl border border-border bg-background p-1">
          {[3, 6, 12].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                period === value
                  ? 'bg-indigo-600 text-white'
                  : 'text-muted hover:text-content'
              }`}
            >
              {value}M
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="size-2.5 rounded-full bg-indigo-500" />
            Commits
          </div>

          <div className="mt-1 text-2xl font-bold">
            {totalCommits.toLocaleString('en-US')}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="size-2.5 rounded-full bg-emerald-500" />
            Pull requests
          </div>

          <div className="mt-1 text-2xl font-bold">
            {totalPRs.toLocaleString('en-US')}
          </div>
        </div>
      </div>

      <div className="mt-6 h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
          >
            <defs>
              <linearGradient id="commitsGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>

              <linearGradient id="prGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              vertical={false}
              stroke="var(--chart-grid)"
              strokeDasharray="4 4"
            />

            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              dy={8}
            />

            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              allowDecimals={false}
            />

            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                color: 'var(--text)',
                fontSize: '13px',
              }}
              labelStyle={{ color: 'var(--text)' }}
            />

            <Area
              type="monotone"
              dataKey="commits"
              name="Commits"
              stroke="#6366f1"
              strokeWidth={3}
              fill="url(#commitsGradient)"
              activeDot={{ r: 5 }}
              isAnimationActive={!reduceMotion}
            />

            <Area
              type="monotone"
              dataKey="pullRequests"
              name="Pull requests"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#prGradient)"
              activeDot={{ r: 4 }}
              isAnimationActive={!reduceMotion}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-4 text-xs text-muted">
        <summary className="cursor-pointer">View monthly data</summary>

        <table className="mt-3 w-full text-left">
          <thead>
            <tr>
              <th>Month</th>
              <th>Commits</th>
              <th>Pull requests</th>
            </tr>
          </thead>

          <tbody>
            {data.map((item) => (
              <tr key={item.month}>
                <td className="py-1">{item.month}</td>
                <td>{item.commits}</td>
                <td>{item.pullRequests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
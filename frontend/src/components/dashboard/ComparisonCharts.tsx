import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import { sectionData, sharedCommitMonths, type ComparisonPair } from '../../utils/developerComparison'
import { summarizeLanguages } from '../../utils/repositoryAnalytics'
import { formatCommitMonth } from '../../utils/commitAnalytics'

export default function ComparisonCharts({ pair }: { pair: ComparisonPair }) {
  const reduceMotion = useReducedMotion()
  const [left, right] = pair
  const names = pair.map((side) => sectionData(side.profile)?.username ?? side.username)
  const leftRepos = sectionData(left.repositories)
  const rightRepos = sectionData(right.repositories)
  const leftLanguages = leftRepos ? summarizeLanguages(leftRepos.repositories) : null
  const rightLanguages = rightRepos ? summarizeLanguages(rightRepos.repositories) : null
  const leftByName = new Map(leftLanguages?.map((row) => [row.name, row]))
  const rightByName = new Map(rightLanguages?.map((row) => [row.name, row]))
  const languages = [...new Set([...leftByName.keys(), ...rightByName.keys()])]
    .map((name) => ({ name, left: leftByName.get(name), right: rightByName.get(name) }))
    .sort((a, b) => ((b.left?.value ?? 0) + (b.right?.value ?? 0)) - ((a.left?.value ?? 0) + (a.right?.value ?? 0)) || a.name.localeCompare(b.name))
    .slice(0, 10)
  const months = sharedCommitMonths(sectionData(left.commits), sectionData(right.commits))
    .map((row) => ({ ...row, label: formatCommitMonth(row.month) }))

  return (
    <>
      <section className="panel min-w-0 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Primary languages</h2>
        <p className="mt-1 text-sm text-muted">Top 10 by combined loaded repository count. Percentages exclude repositories without a primary language.</p>
        {(leftRepos?.truncated || rightRepos?.truncated) && <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">One or both repository lists are truncated.</p>}
        {languages.length === 0 ? (
          <p className="mt-5 text-sm text-muted">No classified languages available yet.</p>
        ) : (
          <div className="mt-5 space-y-4">
            {languages.map((row) => (
              <div key={row.name}>
                <p className="mb-2 text-sm font-semibold">{row.name}</p>
                {([0, 1] as const).map((index) => {
                  const source = index === 0 ? leftLanguages : rightLanguages
                  const data = index === 0 ? row.left : row.right
                  const percentage = data?.percentage ?? 0
                  const available = source !== null && source.length > 0
                  return (
                    <div key={index} className="mt-1.5 grid grid-cols-[18px_minmax(0,1fr)_88px] items-center gap-2 text-xs text-muted">
                      <span>{index === 0 ? 'A' : 'B'}</span>
                      <div className="h-2 rounded-full bg-background">
                        <div className={`h-2 rounded-full ${index === 0 ? 'bg-indigo-500' : 'bg-teal-500'}`} style={{ width: `${available ? percentage : 0}%` }} />
                      </div>
                      <span className="text-right tabular-nums">{available ? `${data?.value ?? 0} · ${percentage.toFixed(1)}%` : '—'}</span>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="panel min-w-0 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Monthly commit comparison</h2>
        <p className="mt-1 text-sm text-muted">Shared completed calendar months only. Current partial months and restricted activity of unknown type are excluded.</p>
        {months.length === 0 ? <p className="mt-5 text-sm text-muted">No shared commit months available yet.</p> : (
          <>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
              <span className="flex items-center gap-2 break-all"><span className="size-2.5 shrink-0 rounded-sm bg-indigo-500" /> A · @{names[0]}</span>
              <span className="flex items-center gap-2 break-all"><span className="size-2.5 shrink-0 rounded-sm bg-teal-500" /> B · @{names[1]}</span>
            </div>
            <div className="mt-5 h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                  <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
                  <Bar dataKey="left" name={`@${names[0]}`} fill="#6366f1" radius={[4, 4, 0, 0]} isAnimationActive={!reduceMotion} />
                  <Bar dataKey="right" name={`@${names[1]}`} fill="#14b8a6" radius={[4, 4, 0, 0]} isAnimationActive={!reduceMotion} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-4 text-sm text-muted">
              <summary className="cursor-pointer">View monthly counts</summary>
              <table className="mt-3 w-full text-left text-sm">
                <thead><tr><th scope="col" className="py-2">Month (UTC)</th><th scope="col" className="text-right">A</th><th scope="col" className="text-right">B</th></tr></thead>
                <tbody>{months.map((row) => <tr key={row.month} className="border-t border-border"><td className="py-2">{row.label}</td><td className="text-right tabular-nums">{row.left.toLocaleString('en-US')}</td><td className="text-right tabular-nums">{row.right.toLocaleString('en-US')}</td></tr>)}</tbody>
              </table>
            </details>
          </>
        )}
      </section>
    </>
  )
}

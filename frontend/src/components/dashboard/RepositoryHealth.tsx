import { useMemo, useState } from 'react'
import { Archive, Clock, ExternalLink, HeartPulse, ListTodo } from 'lucide-react'
import type { RepositoryOverview } from '../../types/github'
import { analyzeRepositoryHealth, filterHealth, healthStatuses, summarizeHealth, type HealthSort, type HealthStatus } from '../../utils/repositoryHealth'
import { repositoryHealthReport } from '../../utils/analyticsReports'
import ReportExport from '../ui/ReportExport'

const statusColors: Record<HealthStatus, string> = {
  Recent: 'bg-emerald-500/10 text-positive',
  Aging: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  Inactive: 'bg-orange-500/10 text-orange-700 dark:text-orange-400',
  Archived: 'bg-surface-hover text-muted',
  Unknown: 'bg-surface-hover text-muted',
}
const field = 'w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-content'
const days = (value: number | null) => value === null ? 'N/A' : value.toLocaleString() + ' d'

export default function RepositoryHealth({ username, data }: { username: string; data: RepositoryOverview }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<HealthStatus | 'All'>('All')
  const [originalOnly, setOriginalOnly] = useState(false)
  const [sort, setSort] = useState<HealthSort>('attention')
  const [now] = useState(() => new Date())
  const rows = useMemo(() => data.repositories.map(repo => analyzeRepositoryHealth(repo, now)), [data, now])
  const summary = summarizeHealth(rows)
  const visible = filterHealth(rows, query, status, originalOnly, sort)
  const cards = [
    { label: 'Average maintenance signal', value: summary.average === null ? 'N/A' : summary.average + '/100', note: summary.scored + '/' + rows.length + ' scored', icon: HeartPulse },
    { label: 'No push in 90+ days', value: summary.counts.Inactive, note: 'Excludes archived and unknown dates', icon: Clock },
    { label: 'Open issues + PRs', value: summary.openItems ?? 'N/A', note: summary.knownBacklogs + '/' + rows.length + ' counts reported', icon: ListTodo },
    { label: 'Archived repositories', value: summary.counts.Archived, note: 'Not given a maintenance score', icon: Archive },
  ]
  return <section className="space-y-5" aria-label="Repository maintenance signals">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Repository maintenance overview</h2>
        <p className="mt-1 text-sm text-muted">{data.truncated ? 'Capped at 300 most recently updated public repositories.' : rows.length + ' loaded public repositories.'} Includes forks and archived projects. Calculated {now.toISOString().slice(0, 10)} UTC.</p>
      </div>
      <ReportExport create={() => repositoryHealthReport(username, visible, data.truncated)} disabled={!visible.length} />
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, note, icon: Icon }) => <article className="panel p-5" key={label}>
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium text-muted">{label}</h3><Icon size={20} className="shrink-0 text-primary" /></div>
        <p className="mt-3 text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{note}</p>
      </article>)}
    </div>
    <section className="panel p-5">
      <h3 className="font-semibold">Activity distribution</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {healthStatuses.map(item => <button key={item} type="button" aria-pressed={status === item} onClick={() => setStatus(status === item ? 'All' : item)}
          className={'rounded-xl border p-3 text-left ' + (status === item ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-hover')}>
          <span className="text-xs text-muted">{item}</span><span className="block text-xl font-bold">{summary.counts[item]}</span>
          <progress className="mt-2 h-2 w-full accent-indigo-500" aria-label={item + ' repositories'} max={Math.max(rows.length, 1)} value={summary.counts[item]} />
        </button>)}
      </div>
      <p className="mt-3 text-xs text-muted">Recent: less than 30 days since push; Aging: 30–89 days; Inactive: 90+ days. Stable or finished projects may legitimately have little activity.</p>
    </section>
    <section className="panel p-5">
      <h3 className="font-semibold">Repository health comparison</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs text-muted">Search repositories<input className={field + ' mt-1'} value={query} onChange={event => setQuery(event.target.value)} placeholder="Repository name" /></label>
        <label className="text-xs text-muted">Activity status<select className={field + ' mt-1'} value={status} onChange={event => setStatus(event.target.value as HealthStatus | 'All')}><option>All</option>{healthStatuses.map(item => <option key={item}>{item}</option>)}</select></label>
        <label className="text-xs text-muted">Sort by<select className={field + ' mt-1'} value={sort} onChange={event => setSort(event.target.value as HealthSort)}><option value="attention">Maintenance review</option><option value="score">Highest score</option><option value="backlog">Most open items</option><option value="name">Name</option></select></label>
        <label className="flex items-center gap-2 self-center text-sm"><input className="accent-indigo-500" type="checkbox" checked={originalOnly} onChange={event => setOriginalOnly(event.target.checked)} /> Original projects only</label>
      </div>
      <p className="mt-4 text-xs text-muted">{visible.length} of {rows.length} repositories · Export includes these filtered rows.</p>
      {visible.length ? <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted"><tr>{['Repository', 'Activity', 'Score /100', 'Last push', 'Last update', 'Age', 'Open issues + PRs', 'Suggested review'].map(label => <th scope="col" key={label} className="px-2 py-3 font-medium">{label}</th>)}</tr></thead>
          <tbody>{visible.map(row => <tr className="border-b border-border align-top last:border-0" key={row.repository.id}>
            <th scope="row" className="max-w-56 px-2 py-4 font-medium"><a className="inline-flex items-center gap-1 break-all text-primary hover:underline" href={'https://github.com/' + encodeURIComponent(username) + '/' + encodeURIComponent(row.repository.name)} target="_blank" rel="noreferrer">{row.repository.name}<ExternalLink size={13} className="shrink-0" /></a>{row.repository.fork && <span className="block text-xs text-muted">Fork</span>}</th>
            <td className="px-2 py-4"><span className={'rounded-full px-2 py-1 text-xs font-medium ' + statusColors[row.status]}>{row.status}</span></td>
            <td className="px-2 py-4 font-semibold tabular-nums">{row.score ?? 'N/A'}{row.score !== null && <progress className="mt-1 block h-2 w-16 accent-indigo-500" aria-label={row.repository.name + ' maintenance signal'} max={100} value={row.score} />}</td>
            <td className="whitespace-nowrap px-2 py-4 tabular-nums">{days(row.pushAge)}</td><td className="whitespace-nowrap px-2 py-4 tabular-nums">{days(row.updatedAge)}</td><td className="whitespace-nowrap px-2 py-4 tabular-nums">{days(row.age)}</td>
            <td className="px-2 py-4 tabular-nums">{row.openItems ?? 'N/A'}{row.repository.issuesEnabled === false && <span className="block text-xs text-muted">Issues disabled</span>}</td>
            <td className="max-w-64 px-2 py-4 text-xs leading-relaxed text-muted">{row.recommendations.join(' ')}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="mt-6 text-sm text-muted">No repositories match the current filters.</p>}
    </section>
    <details className="panel p-5 text-sm">
      <summary className="cursor-pointer font-semibold">How the maintenance score works</summary>
      <p className="mt-3 text-muted">Push recency earns 80 points (0–29 days), 55 (30–89 days), 30 (90–179 days), or 10 (180+ days). A non-empty description adds 20 points. Archived repositories and unknown push dates are not scored.</p>
      <p className="mt-2 text-muted">This is an intentionally limited metadata heuristic, not a code quality, security or productivity assessment. Open issues and pull requests are combined, not scored; a busy backlog is not inherently unhealthy. Missing counts are unavailable, not zero. Age is measured in elapsed 24-hour days.</p>
    </details>
  </section>
}

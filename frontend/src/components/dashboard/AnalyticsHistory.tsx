import ReportExport from '../ui/ReportExport'
import { historyReport } from '../../utils/analyticsReports'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Calendar, Camera, RefreshCw, Search, Trash2 } from 'lucide-react'
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { AuthSession } from '../../hooks/useAuthSession'
import { requestHistory } from '../../services/analyticsHistory'
import { filterHistory, historyChange, historyMetrics, type HistoryMetric, type HistoryView } from '../../utils/analyticsHistory'
import { isValidUsername } from '../../utils/githubUsername'

const number = (value: number | null) => value === null ? '—' : value.toLocaleString('en-US')
const dateLabel = (value: number) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function HistorySeries({ username, csrf, onSelect }: { username: string; csrf: string; onSelect: (username: string) => void }) {
  const [view, setView] = useState<HistoryView | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [range, setRange] = useState<number | null>(null)
  const [metric, setMetric] = useState<HistoryMetric>('followers')
  const lifetime = useRef<AbortController | null>(null)
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    pending.current = true
    requestHistory(csrf, username, 'GET', controller.signal)
      .then((data) => { if (!controller.signal.aborted) setView(data) })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load history.') })
      .finally(() => { if (!controller.signal.aborted) { pending.current = false; setBusy(false) } })
    return () => controller.abort()
  }, [csrf, username])

  async function run(method: 'GET' | 'POST' | 'DELETE') {
    const controller = lifetime.current
    if (!controller || controller.signal.aborted || pending.current) return
    if (method === 'DELETE' && !window.confirm('Delete all saved analytics history for @' + username + '? This cannot be undone.')) return
    pending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await requestHistory(csrf, username, method, controller.signal)
      if (controller.signal.aborted) return
      setView(data)
      if (method === 'POST') { setRange(null); setNotice('Snapshot saved. Further captures today update the same UTC date.') }
      if (method === 'DELETE') setNotice('History deleted.')
    } catch (reason: unknown) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to update history.')
    } finally {
      if (!controller.signal.aborted) { pending.current = false; setBusy(false) }
    }
  }

  const rows = filterHistory(view?.snapshots ?? [], range)
  const latest = rows[rows.length - 1]
  const points = rows.filter((row) => row[metric] !== null).map((row) => ({
    time: Date.parse(row.day + 'T00:00:00Z'), value: row[metric],
  }))
  const label = historyMetrics.find((item) => item.key === metric)?.label ?? 'Metric'

  return (
    <div className="space-y-5">
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">@{username}</h2>
            <p className="mt-1 text-sm text-muted">Save one observation per UTC day, up to 365 captured days per developer.</p></div>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => void run('POST')} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Camera size={17} /> Capture snapshot</button>
            <button disabled={busy} onClick={() => void run('GET')} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold text-muted disabled:opacity-50"><RefreshCw size={16} /> Refresh</button>
            {!!view?.snapshots.length && <button disabled={busy} onClick={() => void run('DELETE')} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm text-red-500 disabled:opacity-50"><Trash2 size={16} /> Delete history</button>}
          </div>
        </div>
        {view && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Tracked developers ({view.trackedUsers.length}/20):</span>
          {view.trackedUsers.length === 0 ? <span>None yet</span> : view.trackedUsers.map((name) =>
            <button key={name} aria-pressed={name.toLowerCase() === username.toLowerCase()} onClick={() => onSelect(name)} className="rounded-full border border-border px-3 py-1.5 hover:text-primary aria-pressed:bg-primary-soft aria-pressed:text-primary">@{name}</button>)}
        </div>}
        {busy && <p role="status" className="mt-4 text-sm text-muted">Working…</p>}
        {notice && <p role="status" className="mt-4 text-sm text-positive">{notice}</p>}
        {error && <p role="alert" className="mt-4 text-sm text-red-500">{error}</p>}
      </section>
      {view && view.snapshots.length === 0 && <section className="panel flex min-h-48 flex-col items-center justify-center p-8 text-center">
        <Calendar size={32} className="mb-3 text-primary" /><h2 className="font-semibold">No snapshots yet</h2>
        <p className="mt-2 max-w-lg text-sm text-muted">Capture a snapshot to start tracking this developer. Earlier dates are not reconstructed.</p>
      </section>}
      {!!view?.snapshots.length && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{rows.length} captured day{rows.length === 1 ? '' : 's'} · UTC</p>
          <div className="flex flex-wrap items-start gap-2">
          <ReportExport disabled={busy || !rows.length} privateData create={() => historyReport(username, rows, range)} />
          <div className="flex rounded-xl border border-border bg-surface p-1">
            {[30, 90, null].map((days) => <button key={days ?? 'all'} aria-pressed={range === days} onClick={() => setRange(days)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted aria-pressed:bg-indigo-600 aria-pressed:text-white">{days === null ? 'All' : days + 'D'}</button>)}
          </div>
          </div>
        </div>
        {latest ? <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {historyMetrics.map((item) => {
              const delta = historyChange(rows, item.key)
              return <div key={item.key} className="panel p-4 sm:p-5">
                <p className="text-sm text-muted">{item.label}</p>
                <p className="mt-2 text-2xl font-bold tabular-nums">{number(latest[item.key])}</p>
                <p className={'mt-1 text-xs ' + (delta !== null && delta > 0 ? 'text-positive' : 'text-muted')}>{delta === null ? 'Change unavailable' : (delta > 0 ? '+' : '') + number(delta) + ' from first observation'}</p>
              </div>
            })}
          </div>
          <section className="panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-lg font-semibold">Observed history</h2><p className="mt-1 text-sm text-muted">Each dot is a saved observation; missing dates and unknown values are not zero.</p></div>
              <select aria-label="History metric" value={metric} onChange={(event) => setMetric(event.target.value as HistoryMetric)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm">{historyMetrics.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
            </div>
            {points.length < 2 ? <p className="py-12 text-center text-sm text-muted">At least two available daily observations are needed to chart this metric.</p>
              : <div className="mt-5 h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 8, right: 15, bottom: 5, left: 0 }}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 4" />
                    <XAxis dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={dateLabel} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <YAxis dataKey="value" type="number" name={label} allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <Tooltip labelFormatter={(value) => dateLabel(Number(value))} formatter={(value, name) => name === 'time' ? dateLabel(Number(value)) : number(Number(value))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                    <Scatter name={label} data={points} fill="#6366f1" isAnimationActive={false} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>}
          </section>
          <section className="panel overflow-hidden p-5 sm:p-6">
            <h2 className="mb-3 text-lg font-semibold">Captured snapshots</h2>
            <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="text-muted"><tr><th className="p-2">UTC date</th>{historyMetrics.map((item) => <th key={item.key} className="p-2 text-right">{item.label}</th>)}</tr></thead>
              <tbody>{[...rows].reverse().map((row) => <tr key={row.day} className="border-t border-border">
                <td className="p-2" title={row.capturedAt}>{row.day}</td>{historyMetrics.map((item) => <td key={item.key} className="p-2 text-right tabular-nums">{number(row[item.key])}</td>)}
              </tr>)}</tbody>
            </table></div>
            <p className="mt-3 text-xs text-muted">Stars and forks are unknown when the public repository list is incomplete. Captures use GitHub data cached for up to five minutes.</p>
          </section>
        </> : <p className="panel p-6 text-sm text-muted">No saved observations in this date range. Select All to see older snapshots.</p>}
      </>}
    </div>
  )
}

export default function AnalyticsHistory({ session, initialUsername }: { session: AuthSession | null; initialUsername: string }) {
  const [username, setUsername] = useState(initialUsername)
  const [selected, setSelected] = useState(initialUsername)
  const [error, setError] = useState('')
  function select(name: string) { setUsername(name); setSelected(name); setError('') }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValidUsername(username.trim())) { setError('Enter a valid GitHub username.'); return }
    select(username.trim())
  }
  if (!session) return <section className="panel p-8 text-muted">Checking account…</section>
  if (!session.authenticated || !session.databaseEnabled || !session.csrfToken) return (
    <section className="panel p-8">
      <h2 className="font-semibold">Account history requires GitHub sign-in and PostgreSQL</h2>
      <p className="mt-2 text-sm text-muted">History is stored privately in your GitScope account. {session.configured && !session.authenticated ? 'Sign in to start capturing snapshots.' : 'Enable PostgreSQL and GitHub OAuth in the backend.'}</p>
      {session.configured && !session.authenticated && <a className="mt-4 inline-block rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white" href="/api/auth/github/login">Sign in with GitHub</a>}
    </section>
  )
  return <div className="space-y-5">
    <form onSubmit={submit} className="panel flex flex-wrap items-center gap-3 p-4">
      <input aria-label="Developer to track" value={username} onChange={(event) => setUsername(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm" placeholder="GitHub username" />
      <button type="submit" className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold"><Search size={16} /> View history</button>
      {error && <p role="alert" className="basis-full text-sm text-red-500">{error}</p>}
    </form>
    <HistorySeries key={session.csrfToken + ':' + selected.toLowerCase()} username={selected} csrf={session.csrfToken} onSelect={select} />
  </div>
}

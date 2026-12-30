import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bell, RefreshCw, Trash2, ExternalLink } from 'lucide-react'
import type { AuthSession } from '../../hooks/useAuthSession'
import type { RepositoryOverview } from '../../types/github'
import { fetchRepositories } from '../../services/githubApi'
import { requestMonitor, type MonitorAction } from '../../services/repositoryMonitor'
import { filterAlerts, type MonitorView } from '../../utils/repositoryMonitor'
import { isValidUsername } from '../../utils/githubUsername'
import { monitorAlertsReport } from '../../utils/analyticsReports'
import ReportExport from '../ui/ReportExport'

const date = (value: string | null) => value === null ? 'Unknown' : new Date(value).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'

function MonitorPanel({ csrf, initialUsername }: { csrf: string; initialUsername: string }) {
  const [view, setView] = useState<MonitorView | null>(null)
  const [input, setInput] = useState(initialUsername)
  const [loaded, setLoaded] = useState<{ username: string; data: RepositoryOverview } | null>(null)
  const [repoId, setRepoId] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const lifetime = useRef<AbortController | null>(null)
  const pending = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller; pending.current = true
    requestMonitor(csrf, { kind: 'list' }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setView(result) })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load watchlist.') })
      .finally(() => { if (!controller.signal.aborted) { pending.current = false; setBusy(false) } })
    return () => controller.abort()
  }, [csrf])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(async () => {
      const controller = lifetime.current
      if (document.visibilityState !== 'visible' || !controller || controller.signal.aborted || pending.current) return
      pending.current = true; setBusy(true)
      try {
        const next = await requestMonitor(csrf, { kind: 'list' }, controller.signal)
        if (!controller.signal.aborted) setView(next)
      } catch (reason) {
        if (!controller.signal.aborted) {
          setAutoRefresh(false)
          setError(reason instanceof Error ? reason.message : 'Inbox refresh failed. Automatic refresh paused.')
        }
      } finally {
        if (!controller.signal.aborted) { pending.current = false; setBusy(false) }
      }
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [csrf, autoRefresh])

  async function run(action: MonitorAction) {
    const controller = lifetime.current
    if (!controller || controller.signal.aborted || pending.current) return
    if (action.kind === 'remove' && !window.confirm('Remove this watch and its saved alerts?')) return
    pending.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const next = await requestMonitor(csrf, action, controller.signal)
      if (controller.signal.aborted) return
      setView(next)
      if (action.kind === 'add') { setRepoId(''); setNotice('Repository watch saved. Initial checks establish a baseline.') }
      if (action.kind === 'check') setNotice('Check completed. Review the alert inbox for any observed changes.')
      if (action.kind === 'remove') setNotice('Watch and its alerts removed.')
      if (action.kind === 'automatic') setNotice(action.enabled ? 'Automatic checks enabled for this repository.' : 'Automatic checks disabled for this repository.')
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Monitoring request failed.')
    } finally {
      if (!controller.signal.aborted) { pending.current = false; setBusy(false) }
    }
  }

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const controller = lifetime.current
    const username = input.trim()
    if (!isValidUsername(username)) { setError('Enter a valid GitHub username.'); return }
    if (!controller || controller.signal.aborted || pending.current) return
    pending.current = true; setBusy(true); setError(''); setNotice(''); setLoaded(null); setRepoId('')
    try {
      const data = await fetchRepositories(username, controller.signal)
      if (!controller.signal.aborted) setLoaded({ username, data })
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load public repositories.')
    } finally {
      if (!controller.signal.aborted) { pending.current = false; setBusy(false) }
    }
  }

  const watches = view?.watches ?? []
  const alerts = view?.alerts ?? []
  const unread = alerts.filter(alert => !alert.read).length
  const visible = filterAlerts(alerts, unreadOnly)
  const choices = (loaded?.data.repositories ?? []).filter(repo => !watches.some(watch => watch.username.toLowerCase() === loaded?.username.toLowerCase() && watch.repositoryId === repo.id))
  return <div className="space-y-5">
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Monitor a public repository</h2><p className="mt-1 text-sm text-muted">Select a public repository from a developer’s loaded portfolio. Manual and automatic checks can use data cached for up to five minutes.</p></div><button type="button" disabled={busy} onClick={() => void run({ kind:'list' })} className="rounded-xl border border-border px-3 py-2 text-sm disabled:opacity-50">Refresh inbox</button></div>
      <form onSubmit={load} className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 text-sm text-muted">GitHub username<input autoComplete="off" value={input} onChange={event => setInput(event.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-content" /></label>
        <button type="submit" disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Load repositories</button>
      </form>
      {loaded && <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 text-sm text-muted">Loaded for @{loaded.username}<select value={repoId} onChange={event => setRepoId(event.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-content"><option value="">Choose a repository</option>{choices.map(repo => <option key={repo.id} value={repo.id}>{repo.name}</option>)}</select></label>
        <button type="button" disabled={busy || !view || !repoId || watches.length >= 20 || !choices.some(repo => String(repo.id) === repoId)} onClick={() => void run({ kind:'add', username:loaded.username, repositoryId:Number(repoId) })} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Add watch</button>
        <p className="w-full text-xs text-muted">{choices.length} available choices{loaded.data.truncated ? ' · Capped at 300 loaded public repositories' : ''}</p>
      </div>}
      {busy && <p role="status" className="text-sm text-muted">Working…</p>}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      {notice && <p role="status" className="text-sm text-positive">{notice}</p>}
    </section>
    <div className="grid gap-4 sm:grid-cols-3">
      {[['Watched repositories', watches.length + '/20'], ['Unread alerts', unread], ['Retained alerts', alerts.length + '/200']].map(([label,value]) => <article key={label} className="panel p-5"><p className="text-sm text-muted">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></article>)}
    </div>
    <section className="panel p-5">
      <h2 className="font-semibold">Watchlist</h2>
      <p className="mt-1 text-xs text-muted">One check per repository per minute at most. Missing repositories retain their baseline.</p>
      {!watches.length ? <p className="mt-4 text-sm text-muted">No repository watches yet.</p> : <div className="mt-4 grid gap-3 lg:grid-cols-2">{watches.map(watch => <article key={watch.id} className="min-w-0 space-y-3 rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><a href={'https://github.com/' + encodeURIComponent(watch.username) + '/' + encodeURIComponent(watch.name)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-sm font-bold text-primary hover:underline">{watch.username}/{watch.name}<ExternalLink size={13} className="shrink-0" /></a>{watch.archived && <span className="text-xs text-muted">Archived</span>}</div>
        <div className="grid grid-cols-3 gap-2 text-xs text-muted"><div>Stars<p className="font-semibold text-content">{watch.stars}</p></div><div>Forks<p className="font-semibold text-content">{watch.forks}</p></div><div>Issues + PRs<p className="font-semibold text-content">{watch.openItems ?? 'Unknown'}</p></div></div>
        <p className="text-xs text-muted">Last checked: {date(watch.checkedAt)}<br/>Last push: {date(watch.pushedAt)}</p>
        <div className="space-y-2 border-t border-border pt-3">
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={watch.automatic === true} disabled={busy || (!view?.automationAvailable && !watch.automatic)}
              onChange={event => void run({ kind:'automatic',id:watch.id,enabled:event.target.checked })} />
            Automatic checks
          </label>
          <p className="text-xs text-muted">{view?.automationAvailable ? 'Eligible after six hours; checks are processed one at a time.' : 'Automatic monitoring is not configured for this account.'}
            {watch.lastAutomaticAttemptAt && <> Last automatic attempt: {date(watch.lastAutomaticAttemptAt)}.</>}</p>
        </div>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void run({ kind:'check', id:watch.id })} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14}/>Check now</button><button type="button" disabled={busy} onClick={() => void run({ kind:'remove', id:watch.id })} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-red-500 disabled:opacity-50"><Trash2 size={14}/>Remove</button></div>
      </article>)}</div>}
    </section>
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Bell size={20} className="text-primary"/><h2 className="font-semibold">Alert inbox</h2></div><ReportExport disabled={!visible.length} privateData create={() => monitorAlertsReport(visible)} /></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={autoRefresh} onChange={event => setAutoRefresh(event.target.checked)} /> Refresh inbox every 30 seconds</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unreadOnly} onChange={event => setUnreadOnly(event.target.checked)} /> Unread only</label><button type="button" disabled={busy || unread === 0} onClick={() => void run({ kind:'readAll' })} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">Mark all read</button></div>
      {!visible.length ? <p className="text-sm text-muted">No matching alerts. Check a repository or refresh the inbox for received webhook events.</p> : <div className="max-h-[500px] space-y-2 overflow-y-auto">{visible.map(alert => <article key={alert.id} className={'rounded-xl border p-3 ' + (alert.read ? 'border-border' : 'border-primary/40 bg-primary-soft')}><div className="flex flex-wrap items-start justify-between gap-2"><p className="break-all text-sm font-semibold">{alert.username}/{alert.repositoryName}</p><span className="text-xs text-muted">{date(alert.observedAt)}</span></div><p className="mt-1 break-words text-sm">{alert.message}</p>{!alert.read && <button type="button" disabled={busy} onClick={() => void run({ kind:'read', id:alert.id })} className="mt-2 text-xs font-semibold text-primary disabled:opacity-50">Mark read</button>}</article>)}</div>}
      <p className="text-xs text-muted">Webhook events, when configured, appear after you refresh the inbox. Automatic refresh only runs while this page is visible and pauses on errors. Webhook alerts do not change the last checked metrics. Open items combine issues and PRs. {view?.emailAvailable ? 'New automatic alerts may also be sent to the configured email address. Manual checks do not send email.' : 'Email notifications are disabled.'}</p>
    </section>
  </div>
}
export default function RepositoryMonitor({ session, initialUsername }: { session: AuthSession | null; initialUsername: string }) {
  if (!session) return <section className="panel p-5 text-sm text-muted">Checking account…</section>
  if (!session.authenticated || !session.databaseEnabled || !session.csrfToken) return <section className="panel p-5"><h2 className="font-semibold">Sign in to monitor repositories</h2><p className="mt-2 text-sm text-muted">An authenticated GitHub account and PostgreSQL storage are required for private watchlists and alerts.</p>{session.configured && !session.authenticated && <a href="/api/auth/github/login" className="mt-3 inline-block rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Sign in with GitHub</a>}</section>
  return <MonitorPanel key={session.csrfToken} csrf={session.csrfToken} initialUsername={initialUsername}/>
}

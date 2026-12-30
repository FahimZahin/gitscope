import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Building2, ExternalLink, Search } from 'lucide-react'
import type { OrganizationOverview } from '../../types/github'
import { fetchOrganization } from '../../services/githubApi'
import { isValidUsername } from '../../utils/githubUsername'
import { repositoryReport } from '../../utils/analyticsReports'
import ReportExport from '../ui/ReportExport'
import RepositorySummary from './RepositorySummary'
import RepositoryList from './RepositoryList'
import LanguageChart from './LanguageChart'
import RepositoryHealth from './RepositoryHealth'
import OrganizationMembersPanel from './OrganizationMembersPanel'

export default function OrganizationAnalytics({ onOpen, onCompare }: { onOpen: (name: string) => void; onCompare: (names: [string, string]) => void }) {
  const [input, setInput] = useState('')
  const [data, setData] = useState<OrganizationOverview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<'repositories' | 'health' | 'members'>('repositories')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = input.trim()
    if (!isValidUsername(name)) { setError('Enter a valid GitHub organization name.'); return }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setData(null); setError(''); setView('repositories')
    try {
      const result = await fetchOrganization(name, controller.signal)
      if (!controller.signal.aborted) setData(result)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load organization.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="space-y-5">
    <section className="panel p-5">
      <h2 className="font-semibold">Find a GitHub organization</h2>
      <form onSubmit={search} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 text-sm text-muted">Organization name<input value={input} onChange={event => setInput(event.target.value)} placeholder="e.g. microsoft or vercel" autoComplete="off" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-content" /></label>
        <button type="submit" disabled={busy} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Search size={16} />{busy ? 'Loading…' : 'Search organization'}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}
    </section>
    {busy && <section className="panel p-5 text-sm text-muted" role="status">Loading public organization repositories…</section>}
    {data && <>
      <section className="panel flex flex-wrap items-center gap-4 p-5">
        <div className="rounded-xl bg-primary-soft p-4 text-primary"><Building2 size={28} /></div>
        <div className="min-w-0 flex-1"><h2 className="break-words text-xl font-bold">{data.name || data.login}</h2><a href={'https://github.com/' + encodeURIComponent(data.login)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">@{data.login}<ExternalLink size={13} /></a>{data.description && <p className="mt-2 text-sm text-muted">{data.description}</p>}</div>
        <div><p className="text-xs text-muted">GitHub public repositories</p><p className="text-2xl font-bold tabular-nums">{data.publicRepos ?? 'N/A'}</p></div>
      </section>
      <p className="text-sm text-muted">{data.repositoryOverview.repositories.length} repositories loaded{data.repositoryOverview.truncated ? ' · Capped at three pages (300 repositories)' : ''}. Counts reflect loaded public repositories only; organization totals can change independently.</p>
      <div role="group" aria-label="Organization analytics view" className="flex flex-wrap gap-2">
        {(['repositories', 'health', 'members'] as const).map(item => <button type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)} className={'rounded-xl border px-4 py-2 text-sm font-medium ' + (view === item ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-muted')}>{item === 'repositories' ? 'Repositories' : item === 'health' ? 'Maintenance' : 'Public members'}</button>)}
      </div>
      {view === 'repositories' && <>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Public repository metrics</h2><ReportExport create={() => repositoryReport(data.login, data.repositoryOverview)} /></div>
        <RepositorySummary username={data.login} repositories={data.repositoryOverview.repositories} />
        <div className="grid gap-4 xl:grid-cols-3"><LanguageChart repositories={data.repositoryOverview.repositories} /><div className="min-w-0 xl:col-span-2"><RepositoryList username={data.login} repositories={data.repositoryOverview.repositories} truncated={data.repositoryOverview.truncated} /></div></div>
      </>}
      {view === 'health' && <RepositoryHealth username={data.login} data={data.repositoryOverview} />}
      {view === 'members' && <OrganizationMembersPanel key={data.login} login={data.login} onOpen={onOpen} onCompare={onCompare} />}
    </>}
  </div>
}

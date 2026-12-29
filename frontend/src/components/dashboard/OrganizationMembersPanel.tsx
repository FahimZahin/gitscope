import { useEffect, useRef, useState } from 'react'
import { fetchOrganizationMembers } from '../../services/githubApi'
import { filterMembers, toggleMember } from '../../utils/organizationAnalytics'
import { organizationMembersReport } from '../../utils/analyticsReports'
import type { OrganizationMembers } from '../../types/github'
import ReportExport from '../ui/ReportExport'

export default function OrganizationMembersPanel({ login, onOpen, onCompare }: {
  login: string
  onOpen: (login: string) => void
  onCompare: (names: [string, string]) => void
}) {
  const [data, setData] = useState<OrganizationMembers | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function load() {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const result = await fetchOrganizationMembers(login, controller.signal)
      if (!controller.signal.aborted) { setData(result); setSelected([]); setQuery(''); setPage(1) }
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load members.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  const filtered = filterMembers(data?.members ?? [], query)
  const pages = Math.max(1, Math.ceil(filtered.length / 12))
  const current = Math.min(page, pages)
  return <section className="panel space-y-4 p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Public member analytics</h2>
        <p className="mt-1 text-sm text-muted">Only people with publicly visible membership and supported GitHub usernames. This is not a complete employee roster or a list of GitHub teams.</p>
      </div>
      {data && <ReportExport create={() => organizationMembersReport(login, filtered, data.truncated)} />}
    </div>
    {!data && <button type="button" disabled={busy} onClick={() => void load()} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Loading members…' : 'Load public members'}</button>}
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-xs text-muted">Search members <input className="ml-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-content" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} placeholder="Username" /></label>
        <button type="button" disabled={selected.length !== 2} onClick={() => { if (selected.length === 2) onCompare([selected[0], selected[1]]) }} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Compare selected ({selected.length}/2)</button>
      </div>
      <p className="text-xs text-muted">{filtered.length} of {data.members.length} loaded public members{data.truncated ? ' · Limited to two pages' : ''}. Comparison uses individual public GitHub profiles, not contributions to this organization.</p>
      {selected.length > 0 && <div className="flex flex-wrap gap-2">{selected.map(member => <button key={member} type="button" onClick={() => setSelected(previous => previous.filter(value => value !== member))} className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary" aria-label={'Remove ' + member + ' from comparison'}>@{member} ×</button>)}</div>}
      {filtered.length === 0 ? <p className="text-sm text-muted">No matching public members.</p> : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice((current - 1) * 12, current * 12).map(member => <div key={member} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border p-3">
          <button type="button" onClick={() => onOpen(member)} className="min-w-0 break-all text-left text-sm font-medium text-primary hover:underline">@{member}</button>
          <label className="flex shrink-0 items-center gap-1 text-xs text-muted"><input type="checkbox" aria-label={'Select ' + member} checked={selected.includes(member)} disabled={selected.length === 2 && !selected.includes(member)} onChange={() => setSelected(previous => toggleMember(previous, member, data.members))} /> Compare</label>
        </div>)}
      </div>}
      {pages > 1 && <div className="flex items-center justify-end gap-3 text-xs"><button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} className="rounded border border-border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {current} of {pages}</span><button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} className="rounded border border-border px-3 py-2 disabled:opacity-40">Next</button></div>}
    </>}
  </section>
}

import { useState, type FormEvent } from 'react'
import { ArrowLeftRight, GitCompare, LoaderCircle, Search } from 'lucide-react'
import { isValidUsername } from '../../services/githubApi'
import type { DeveloperProfile } from '../../types/github'
import { useDeveloperComparison } from '../../hooks/useDeveloperComparison'
import { validateComparisonNames } from '../../utils/developerComparison'
import ComparisonProfiles from './ComparisonProfiles'
import ComparisonMetrics from './ComparisonMetrics'
import ComparisonCharts from './ComparisonCharts'

export default function DeveloperComparison({ initialUsername, initialOpponent = '', isSaved, onToggleSave, bookmarksDisabled }: {
  initialUsername: string
  initialOpponent?: string
  isSaved: (username: string) => boolean
  onToggleSave: (profile: DeveloperProfile) => void
  bookmarksDisabled: boolean
}) {
  const [left, setLeft] = useState(initialUsername)
  const [right, setRight] = useState(initialOpponent)
  const [error, setError] = useState('')
  const { pair, busy, compare, cancel } = useDeveloperComparison()

  function handleCompare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validated = validateComparisonNames(left, right, isValidUsername)
    if (!validated.ok) {
      setError(validated.error)
      return
    }
    setError('')
    compare(validated.names)
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-6">
        <form onSubmit={handleCompare} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Compare two developers</h2>
            <p className="mt-1 text-sm text-muted">Compare GitHub profiles, repository metrics, languages and shared activity periods.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-end">
            <label className="block min-w-0">
              <span className="mb-2 flex items-center gap-2 text-sm font-medium"><span className="size-2.5 rounded-full bg-indigo-500" /> Developer A</span>
              <div className="relative">
                <Search size={17} className="absolute left-3 top-3.5 text-muted" />
                <input value={left} onChange={(event) => { setLeft(event.target.value); setError('') }} placeholder="GitHub username" autoComplete="off"
                  className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm" />
              </div>
            </label>
            <button type="button" aria-label="Swap usernames" title="Swap usernames" onClick={() => { setLeft(right); setRight(left); setError('') }}
              className="flex size-11 items-center justify-center rounded-xl border border-border bg-background text-muted hover:text-primary">
              <ArrowLeftRight size={18} />
            </button>
            <label className="block min-w-0">
              <span className="mb-2 flex items-center gap-2 text-sm font-medium"><span className="size-2.5 rounded-full bg-teal-500" /> Developer B</span>
              <div className="relative">
                <Search size={17} className="absolute left-3 top-3.5 text-muted" />
                <input value={right} onChange={(event) => { setRight(event.target.value); setError('') }} placeholder="Another GitHub username" autoComplete="off"
                  className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm" />
              </div>
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
              {busy ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" /> : <GitCompare size={18} />}
              {busy ? 'Comparing…' : 'Compare developers'}
            </button>
            {busy && <button type="button" onClick={cancel} className="rounded-xl border border-border px-4 py-3 text-sm font-medium hover:bg-surface-hover">Cancel</button>}
            {busy && <span role="status" className="text-xs text-muted">Loading data sources sequentially to reduce API pressure.</span>}
          </div>
        </form>
      </section>
      {pair ? (
        <>
          <ComparisonProfiles pair={pair} isSaved={isSaved} onToggleSave={onToggleSave} bookmarksDisabled={bookmarksDisabled} />
          <ComparisonMetrics pair={pair} busy={busy} />
          <ComparisonCharts pair={pair} />
        </>
      ) : (
        <section className="panel flex min-h-60 flex-col items-center justify-center p-8 text-center">
          <GitCompare size={34} className="mb-4 text-primary" />
          <h2 className="text-lg font-semibold">Ready to compare</h2>
          <p className="mt-2 text-sm text-muted">Enter two usernames above to view side-by-side analytics.</p>
        </section>
      )}
    </div>
  )
}

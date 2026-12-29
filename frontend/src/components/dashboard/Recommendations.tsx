import { useEffect, useRef, useState } from 'react'
import { Lightbulb, Sparkles } from 'lucide-react'
import { fetchRecommendations, generateAiRecommendations } from '../../services/githubApi'
import type { AuthSession } from '../../hooks/useAuthSession'
import type { RecommendationSnapshot, AiRecommendation, RecommendationFacts } from '../../types/github'
import { buildRecommendations } from '../../utils/recommendations'
import { recommendationsReport } from '../../utils/analyticsReports'
import ReportExport from '../ui/ReportExport'

function sameFacts(a: RecommendationFacts, b: RecommendationFacts) {
  return a.loaded === b.loaded && a.truncated === b.truncated && a.original === b.original && a.archived === b.archived &&
    a.reviewable === b.reviewable && a.inactive === b.inactive && a.unknownPush === b.unknownPush &&
    a.missingDescriptions === b.missingDescriptions && a.knownBacklogs === b.knownBacklogs && a.openItems === b.openItems
}

export default function Recommendations({ username, session }: { username: string; session: AuthSession | null }) {
  const [snapshot, setSnapshot] = useState<RecommendationSnapshot | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [ai, setAi] = useState<AiRecommendation | null>(null)
  const [aiError, setAiError] = useState('')
  const [busy, setBusy] = useState(false)
  const [consent, setConsent] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetchRecommendations(username, controller.signal).then(value => {
      if (!controller.signal.aborted) setSnapshot(value)
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load recommendations.')
    })
    return () => controller.abort()
  }, [username, attempt])
  useEffect(() => () => request.current?.abort(), [])

  async function generate() {
    if (!snapshot?.aiAvailable || !session?.csrfToken || !consent || busy) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setAiError(''); setAi(null); setConsent(false)
    try {
      const result = await generateAiRecommendations(username, session.csrfToken, controller.signal)
      if (!controller.signal.aborted) {
        setAi(result)
        // Use fresh server facts if the cache was refreshed between preview and generation.
        setSnapshot(previous => previous ? { ...previous, facts: result.facts } : previous)
      }
    } catch (reason) {
      if (!controller.signal.aborted) setAiError(reason instanceof Error ? reason.message : 'AI unavailable.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (error) return <section className="panel p-5" role="alert"><p className="text-sm text-red-500">{error}</p><button type="button" className="mt-3 text-sm font-semibold text-primary" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Retry recommendations</button></section>
  if (!snapshot) return <section className="panel p-5 text-sm text-muted" role="status">Loading public repository metadata…</section>
  const facts = snapshot.facts
  const recommendations = buildRecommendations(facts)
  const eligible = snapshot.aiAvailable && session?.authenticated === true && session.username?.toLowerCase() === username.toLowerCase()
  const cards = [
    ['Reviewable repositories', facts.reviewable, 'Non-archived originals'],
    ['No push in 90+ days', facts.inactive, facts.unknownPush + ' push dates unknown'],
    ['Missing descriptions', facts.missingDescriptions, 'Reviewable repositories'],
    ['Open issues + PRs', facts.knownBacklogs ? facts.openItems : 'N/A', facts.knownBacklogs + '/' + facts.reviewable + ' counts reported'],
  ] as const
  return <section className="space-y-5" aria-label="Developer recommendations">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Public portfolio recommendations</h2><p className="mt-1 text-sm text-muted">{facts.loaded} loaded public repositories{facts.truncated ? ' · limited sample (300 maximum)' : ''}. Suggestions focus on non-archived original repositories.</p></div>
      <ReportExport create={() => recommendationsReport(username, facts, recommendations, eligible && ai && sameFacts(ai.facts, facts) ? ai.advice : null)} />
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, detail]) => <article key={label} className="panel p-5"><h3 className="text-sm font-medium text-muted">{label}</h3><p className="mt-3 text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></article>)}</div>
    <section className="panel p-5">
      <div className="flex items-center gap-2"><Lightbulb className="text-primary" size={20}/><h3 className="font-semibold">Rule-based suggestions</h3></div>
      <p className="mt-1 text-xs text-muted">Calculated from loaded metadata. No AI service is used for these suggestions.</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">{recommendations.map(row => <article key={row.title} className="rounded-xl border border-border p-4"><h4 className="font-semibold">{row.title}</h4><p className="mt-1 text-xs font-medium text-primary">{row.evidence}</p><p className="mt-2 text-sm text-muted">{row.action}</p></article>)}</div>
    </section>
    <section className="panel space-y-3 p-5">
      <div className="flex items-center gap-2"><Sparkles className="text-primary" size={20}/><h3 className="font-semibold">Optional AI recommendations</h3></div>
      <p className="text-sm text-muted">AI receives only aggregate public repository counts and coverage flags, not your username, repository names, source code, tokens or contribution calendar. Provider requests may incur charges.</p>
      {eligible ? <>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-indigo-500" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} /> I agree to send these aggregate metrics to OpenAI to generate advice.</label>
        <button type="button" disabled={!consent || busy} onClick={() => void generate()} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Generating…' : 'Generate AI advice'}</button>
      </> : <p className="text-sm text-muted">AI is disabled for this profile. The configured GitHub owner must sign in and view their own profile to use it. Rule-based recommendations are available above.</p>}
      {aiError && <p role="alert" className="text-sm text-red-500">{aiError}</p>}
      {ai && eligible && <div className="rounded-xl border border-border p-4"><h4 className="text-sm font-semibold">AI-generated advice</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{ai.advice}</p><p className="mt-3 text-xs text-muted">Review before acting; AI can make mistakes. This is not a code review, security audit or productivity assessment.</p></div>}
    </section>
  </section>
}

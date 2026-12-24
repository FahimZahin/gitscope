import { useContributions } from '../../hooks/useContributions'
import ContributionHeatmap from './ContributionHeatmap'

export default function ContributionAnalytics({ username }: { username: string }) {
  const { data, error, retry } = useContributions(username)
  return (
    <div className="mb-6">
      {error ? (
        <section role="alert" className="panel p-6">
          <h2 className="font-semibold">Contribution analytics unavailable</h2>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <button type="button" onClick={retry} className="mt-4 text-sm font-semibold text-primary hover:underline">Retry contributions</button>
        </section>
      ) : data ? <ContributionHeatmap key={data.days.at(-1)?.date} calendar={data} /> : (
        <section role="status" className="panel p-6 text-sm text-muted">Loading GitHub contribution calendar…</section>
      )}
    </div>
  )
}

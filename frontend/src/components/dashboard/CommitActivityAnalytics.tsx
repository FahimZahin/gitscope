import { useCommitActivity } from '../../hooks/useCommitActivity'
import CommitActivityChart from './CommitActivityChart'

export default function CommitActivityAnalytics({ username }: { username: string }) {
  const { data, error, retry } = useCommitActivity(username)
  if (error) return (
    <section role="alert" className="panel p-6">
      <h2 className="font-semibold">Commit activity unavailable</h2>
      <p className="mt-2 text-sm text-muted">{error}</p>
      <button type="button" onClick={retry} className="mt-4 text-sm font-semibold text-primary hover:underline">Retry commit activity</button>
    </section>
  )
  if (!data) return <section role="status" className="panel p-6 text-sm text-muted">Loading monthly commit contributions…</section>
  return <CommitActivityChart username={username} activity={data} />
}

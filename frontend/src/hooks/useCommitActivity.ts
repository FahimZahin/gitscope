import { useEffect, useState } from 'react'
import { fetchCommitActivity } from '../services/githubApi'
import type { CommitActivity } from '../types/github'

export function useCommitActivity(username: string) {
  const [data, setData] = useState<CommitActivity | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchCommitActivity(username, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load commit activity.')
      })
    return () => controller.abort()
  }, [username, attempt])

  function retry() {
    setData(null)
    setError(null)
    setAttempt((previous) => previous + 1)
  }
  return { data, error, retry }
}

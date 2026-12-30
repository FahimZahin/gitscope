import { useEffect, useState } from 'react'
import { fetchRepositories } from '../services/githubApi'
import type { RepositoryOverview } from '../types/github'

export function useRepositories(username: string, enabled = true) {
  const [data, setData] = useState<RepositoryOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()

    fetchRepositories(username, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) { setData(result); setError(null) }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setData(null)
          setError(reason instanceof Error ? reason.message : 'Unable to load repositories.')
        }
      })

    return () => controller.abort()
  }, [username, attempt, enabled])

  function retry() {
    setError(null)
    setData(null)
    setAttempt((previous) => previous + 1)
  }

  return { data, error, retry }
}

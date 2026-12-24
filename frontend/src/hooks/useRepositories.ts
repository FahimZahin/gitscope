import { useEffect, useState } from 'react'
import { fetchRepositories } from '../services/githubApi'
import type { RepositoryOverview } from '../types/github'

export function useRepositories(username: string) {
  const [data, setData] = useState<RepositoryOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    fetchRepositories(username, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Unable to load repositories.')
        }
      })

    return () => controller.abort()
  }, [username, attempt])

  function retry() {
    setError(null)
    setData(null)
    setAttempt((previous) => previous + 1)
  }

  return { data, error, retry }
}

import { useEffect, useState } from 'react'
import { fetchContributions } from '../services/githubApi'
import type { ContributionCalendar } from '../types/github'

export function useContributions(username: string) {
  const [data, setData] = useState<ContributionCalendar | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchContributions(username, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load contributions.')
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

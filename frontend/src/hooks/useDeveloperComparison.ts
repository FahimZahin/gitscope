import { useEffect, useRef, useState } from 'react'
import { fetchDeveloperProfile, fetchRepositories, fetchContributions, fetchCommitActivity } from '../services/githubApi'
import { createComparison, loadComparison, comparisonBusy, type ComparisonPair } from '../utils/developerComparison'

const fetchers = {
  profile: fetchDeveloperProfile,
  repositories: fetchRepositories,
  contributions: fetchContributions,
  commits: fetchCommitActivity,
}

export function useDeveloperComparison() {
  const controller = useRef<AbortController | null>(null)
  const [pair, setPair] = useState<ComparisonPair | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  function compare(names: [string, string]) {
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    setPair(createComparison(names))
    void loadComparison(names, fetchers, request.signal, setPair)
  }

  function cancel() {
    controller.current?.abort()
    controller.current = null
    setPair(null)
  }

  return { pair, compare, cancel, busy: pair !== null && comparisonBusy(pair) }
}

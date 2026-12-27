import { useEffect, useState } from 'react'

import {
  fetchDeveloperProfile,
  GitHubApiError,
  isValidUsername,
} from '../services/githubApi'

import type { DeveloperProfile } from '../types/github'
import type { RateLimitSource } from '../utils/rateLimit'

const DEFAULT_USERNAME = 'FahimZahin'
const PROFILE_KEY = 'gitscope-selected-profile'
const HISTORY_KEY = 'gitscope-search-history'

function getInitialUsername(): string {
  try {
    const saved = localStorage.getItem(PROFILE_KEY)

    return saved && isValidUsername(saved)
      ? saved
      : DEFAULT_USERNAME
  } catch {
    return DEFAULT_USERNAME
  }
}

function getHistory(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(HISTORY_KEY) ?? '[]',
    )

    if (!Array.isArray(saved)) return []

    return saved
      .filter(
        (item): item is string =>
          typeof item === 'string' && isValidUsername(item),
      )
      .slice(0, 5)
  } catch {
    return []
  }
}

function saveValue(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}

interface ProfileFailure {
  status: number
  message: string
  retryAt?: number | null
  rateLimitSource?: RateLimitSource | null
}

export function useDeveloperProfile() {
  const [username, setUsername] = useState(getInitialUsername)
  const [profile, setProfile] = useState<DeveloperProfile | null>(null)
  const [error, setError] = useState<ProfileFailure | null>(null)
  const [history, setHistory] = useState<string[]>(getHistory)
  const [requestId, setRequestId] = useState(0)

  useEffect(() => {
    saveValue(HISTORY_KEY, JSON.stringify(history))
  }, [history])

  useEffect(() => {
    const controller = new AbortController()

    const timer = window.setTimeout(() => {
      fetchDeveloperProfile(username, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return

          setProfile(data)
          setError(null)

          saveValue(PROFILE_KEY, data.username)

          setHistory((previous) => [
            data.username,
            ...previous.filter(
              (item) =>
                item.toLowerCase() !== data.username.toLowerCase(),
            ),
          ].slice(0, 5))
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return

          if (reason instanceof GitHubApiError) {
            setError({
              status: reason.status,
              message: reason.message,
              retryAt: reason.retryAt,
              rateLimitSource: reason.rateLimitSource,
            })
          } else {
            setError({
              status: 0,
              message:
                'Check your internet connection and make sure the backend is running.',
            })
          }
        })
    }, 100)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [username, requestId])

  function searchDeveloper(value: string) {
    const normalized = value.trim()

    if (!isValidUsername(normalized)) return

    setProfile(null)
    setError(null)
    setUsername(normalized)
    setRequestId((previous) => previous + 1)
  }

  function retry() {
    searchDeveloper(username)
  }

  function goHome() {
    searchDeveloper(DEFAULT_USERNAME)
  }

  function clearHistory() {
    setHistory([])
  }

  return {
    username,
    profile,
    error,
    history,
    loading: !profile && !error,
    searchDeveloper,
    retry,
    goHome,
    clearHistory,
  }
}
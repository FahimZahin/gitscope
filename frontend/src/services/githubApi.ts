import type {
  DeveloperProfile,
  ApiErrorResponse,
  RepositoryOverview,
  ContributionCalendar,
  CommitActivity,
} from '../types/github'
import { isContributionCalendar } from '../utils/contributionAnalytics'
import { isCommitActivity } from '../utils/commitAnalytics'

export class GitHubApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GitHubApiError'
    this.status = status
  }
}

export function isValidUsername(username: string): boolean {
  return (
    /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?!-)){0,38}$/.test(username)
    && !username.endsWith('-')
  )
}

export async function fetchDeveloperProfile(
  username: string,
  signal?: AbortSignal,
): Promise<DeveloperProfile> {
  const normalized = username.trim()

  if (!isValidUsername(normalized)) {
    throw new GitHubApiError(400, 'Enter a valid GitHub username.')
  }

  const response = await fetch(
    `/api/v1/github/users/${encodeURIComponent(normalized)}`,
    {
      method: 'GET',
      signal,
      headers: {
        Accept: 'application/json',
      },
    },
  )

  if (!response.ok) {
    let message = 'Unable to retrieve this GitHub profile.'

    try {
      const error: ApiErrorResponse = await response.json()

      if (error.message) {
        message = error.message
      }
    } catch {
      message = 'The server returned an unexpected response.'
    }

    throw new GitHubApiError(response.status, message)
  }

  const profile: DeveloperProfile = await response.json()

  if (
    !profile
    || typeof profile.username !== 'string'
    || typeof profile.publicRepos !== 'number'
    || typeof profile.followers !== 'number'
    || typeof profile.following !== 'number'
    || typeof profile.publicGists !== 'number'
  ) {
    throw new GitHubApiError(502, 'Invalid profile data received.')
  }

  return profile
}

export async function fetchRepositories(
  username: string,
  signal?: AbortSignal,
): Promise<RepositoryOverview> {
  if (!isValidUsername(username)) {
    throw new GitHubApiError(400, 'Enter a valid GitHub username.')
  }

  const response = await fetch(
    `/api/v1/github/users/${encodeURIComponent(username)}/repositories`,
    { signal, headers: { Accept: 'application/json' } },
  )

  if (!response.ok) {
    let message = 'Unable to load repositories.'
    try {
      const error: ApiErrorResponse = await response.json()
      if (typeof error.message === 'string') message = error.message
    } catch {
      // Keep the fallback message for non-JSON responses.
    }
    throw new GitHubApiError(response.status, message)
  }

  const data: RepositoryOverview = await response.json()
  if (!data || !Array.isArray(data.repositories) || typeof data.truncated !== 'boolean'
    || !data.repositories.every((repo) =>
      repo && Number.isSafeInteger(repo.id) && typeof repo.name === 'string'
      && (repo.description === null || typeof repo.description === 'string')
      && (repo.language === null || typeof repo.language === 'string')
      && Number.isSafeInteger(repo.stars) && Number.isSafeInteger(repo.forks)
      && typeof repo.createdAt === 'string' && Number.isFinite(Date.parse(repo.createdAt))
      && typeof repo.updatedAt === 'string' && Number.isFinite(Date.parse(repo.updatedAt))
      && typeof repo.fork === 'boolean' && typeof repo.archived === 'boolean')) {
    throw new GitHubApiError(502, 'Invalid repository data received.')
  }

  return data
}


export async function fetchContributions(username: string, signal?: AbortSignal): Promise<ContributionCalendar> {
  if (!isValidUsername(username)) throw new GitHubApiError(400, 'Enter a valid GitHub username.')
  const response = await fetch(
    `/api/v1/github/users/${encodeURIComponent(username)}/contributions`,
    { signal, headers: { Accept: 'application/json' } },
  )
  if (!response.ok) {
    let message = 'Unable to load contributions.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch {
      // Keep fallback message for non-JSON responses.
    }
    throw new GitHubApiError(response.status, message)
  }

  const data: ContributionCalendar = await response.json()
  if (!isContributionCalendar(data)) {
    throw new GitHubApiError(502, 'Invalid contribution calendar received.')
  }
  return data
}


export async function fetchCommitActivity(username: string, signal?: AbortSignal): Promise<CommitActivity> {
  if (!isValidUsername(username)) throw new GitHubApiError(400, 'Enter a valid GitHub username.')
  const response = await fetch(
    `/api/v1/github/users/${encodeURIComponent(username)}/commit-activity`,
    { signal, headers: { Accept: 'application/json' } },
  )
  if (!response.ok) {
    let message = 'Unable to load commit activity.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch {
      // Keep the fallback message.
    }
    throw new GitHubApiError(response.status, message)
  }
  const data: unknown = await response.json()
  if (!isCommitActivity(data)) throw new GitHubApiError(502, 'Invalid commit activity received.')
  return data
}

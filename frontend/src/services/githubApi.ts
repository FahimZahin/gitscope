import type {
  DeveloperProfile,
  ApiErrorResponse,
  RepositoryOverview,
  ContributionCalendar,
  CommitActivity,
  OrganizationOverview,
  OrganizationMembers,
  RecommendationSnapshot,
  AiRecommendation,
  RepositoryCommitHistory,
  RepositoryReleaseHistory,
  RepositoryWorkHistory,
  RepositoryLanguageComposition,
  RepositoryProjectMetadata,
} from '../types/github'
import { isRecommendationSnapshot, isAiRecommendation } from '../utils/recommendations'
import { isOrganizationOverview, isOrganizationMembers } from '../utils/organizationAnalytics'
import { isContributionCalendar } from '../utils/contributionAnalytics'
import { isCommitActivity } from '../utils/commitAnalytics'
import { isRepositoryProjectMetadata } from '../utils/repositoryMetadata'
import { isRepositoryLanguageComposition } from '../utils/repositoryLanguages'
import { isRepositoryWorkHistory } from '../utils/repositoryWork'
import { isRepositoryReleaseHistory } from '../utils/repositoryReleases'
import { isRepositoryName, isRepositoryCommitHistory } from '../utils/repositoryCommits'
import { isValidUsername } from '../utils/githubUsername'
import { retryDeadline, formatCooldown, remainingSeconds, rateLimitSource, type RateLimitSource } from '../utils/rateLimit'

export { isValidUsername } from '../utils/githubUsername'

export class GitHubApiError extends Error {
  status: number
  retryAt: number | null
  rateLimitSource: RateLimitSource | null

  constructor(status: number, message: string, retryAt: number | null = null, source: RateLimitSource | null = null) {
    super(message)
    this.retryAt = retryAt
    this.rateLimitSource = source
    this.name = 'GitHubApiError'
    this.status = status
  }
}

function apiError(response: Response, message: string): GitHubApiError {
  if (response.status !== 429) return new GitHubApiError(response.status, message)
  const now = Date.now()
  const deadline = retryDeadline(response.headers.get('Retry-After'), now)
  const source = rateLimitSource(response.headers.get('X-GitScope-Rate-Limit'))
  const service = source === 'github' ? 'GitHub' : 'GitScope'
  return new GitHubApiError(429, `${service} request limit reached. Wait at least ${formatCooldown(remainingSeconds(deadline, now))} before retrying.`, deadline, source)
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

    throw apiError(response, message)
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
    throw apiError(response, message)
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
    throw apiError(response, message)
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
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isCommitActivity(data)) throw new GitHubApiError(502, 'Invalid commit activity received.')
  return data
}

async function organizationRequest(login: string, members: boolean, signal?: AbortSignal): Promise<unknown> {
  if (!isValidUsername(login)) throw new GitHubApiError(400, 'Enter a valid GitHub organization name.')
  const response = await fetch('/api/v1/github/organizations/' + encodeURIComponent(login) + (members ? '/members' : ''),
    { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = members ? 'Unable to load public members.' : 'Unable to load the organization.'
    try {
      const error: ApiErrorResponse = await response.json()
      if (typeof error.message === 'string') message = error.message
    } catch { /* keep fallback */ }
    if (response.status === 404) message = 'GitHub organization not found or not publicly accessible.'
    throw apiError(response, message)
  }
  return response.json()
}

export async function fetchOrganization(login: string, signal?: AbortSignal): Promise<OrganizationOverview> {
  const data = await organizationRequest(login, false, signal)
  if (!isOrganizationOverview(data) || data.login.toLowerCase() !== login.toLowerCase())
    throw new GitHubApiError(502, 'Invalid organization data received.')
  return data
}

export async function fetchOrganizationMembers(login: string, signal?: AbortSignal): Promise<OrganizationMembers> {
  const data = await organizationRequest(login, true, signal)
  if (!isOrganizationMembers(data)) throw new GitHubApiError(502, 'Invalid public member data received.')
  return data
}

async function recommendationsRequest(username: string, csrf: string | null, signal?: AbortSignal): Promise<unknown> {
  if (!isValidUsername(username)) throw new GitHubApiError(400, 'Enter a valid GitHub username.')
  const response = await fetch('/api/v1/github/users/' + encodeURIComponent(username) + '/recommendations' + (csrf ? '/ai' : ''),
    { method: csrf ? 'POST' : 'GET', signal, credentials: 'same-origin', cache: 'no-store',
      headers: csrf ? { Accept: 'application/json', 'X-GitScope-CSRF': csrf } : { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load recommendations.'
    try {
      const error: ApiErrorResponse = await response.json()
      if (typeof error.message === 'string') message = error.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  return response.json()
}
export async function fetchRecommendations(username: string, signal?: AbortSignal): Promise<RecommendationSnapshot> {
  const data = await recommendationsRequest(username, null, signal)
  if (!isRecommendationSnapshot(data)) throw new GitHubApiError(502, 'Invalid recommendation data.')
  return data
}
export async function generateAiRecommendations(username: string, csrf: string, signal?: AbortSignal): Promise<AiRecommendation> {
  if (!csrf) throw new GitHubApiError(403, 'Sign in to generate AI recommendations.')
  const data = await recommendationsRequest(username, csrf, signal)
  if (!isAiRecommendation(data)) throw new GitHubApiError(502, 'Invalid AI recommendation response.')
  return data
}

export async function fetchRepositoryCommits(owner: string, name: string, signal?: AbortSignal): Promise<RepositoryCommitHistory> {
  if (!isValidUsername(owner) || !isRepositoryName(name)) throw new GitHubApiError(400, 'Invalid repository name.')
  const response = await fetch('/api/v1/github/repositories/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/commits',
    { signal, cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load repository commit history.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isRepositoryCommitHistory(data)) throw new GitHubApiError(502, 'Invalid repository commit history received.')
  return data
}

export async function fetchRepositoryReleases(owner: string, name: string, signal?: AbortSignal): Promise<RepositoryReleaseHistory> {
  if (!isValidUsername(owner) || !isRepositoryName(name)) throw new GitHubApiError(400, 'Invalid repository name.')
  const response = await fetch('/api/v1/github/repositories/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/releases',
    { signal, cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load repository releases.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isRepositoryReleaseHistory(data)) throw new GitHubApiError(502, 'Invalid repository release data received.')
  return data
}

export async function fetchRepositoryWork(owner: string, name: string, signal?: AbortSignal): Promise<RepositoryWorkHistory> {
  if (!isValidUsername(owner) || !isRepositoryName(name)) throw new GitHubApiError(400, 'Invalid repository name.')
  const response = await fetch('/api/v1/github/repositories/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/work',
    { signal, cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load repository issue and pull request analytics.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isRepositoryWorkHistory(data)) throw new GitHubApiError(502, 'Invalid repository issue and pull request data received.')
  return data
}

export async function fetchRepositoryLanguages(owner: string, name: string, signal?: AbortSignal): Promise<RepositoryLanguageComposition> {
  if (!isValidUsername(owner) || !isRepositoryName(name)) throw new GitHubApiError(400, 'Invalid repository name.')
  const response = await fetch('/api/v1/github/repositories/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/languages',
    { signal, cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load repository language composition.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isRepositoryLanguageComposition(data)) throw new GitHubApiError(502, 'Invalid repository language data received.')
  return data
}

export async function fetchRepositoryMetadata(owner: string, name: string, signal?: AbortSignal): Promise<RepositoryProjectMetadata> {
  if (!isValidUsername(owner) || !isRepositoryName(name)) throw new GitHubApiError(400, 'Invalid repository name.')
  const response = await fetch('/api/v1/github/repositories/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name) + '/metadata',
    { signal, cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) {
    let message = 'Unable to load repository project metadata.'
    try {
      const data: ApiErrorResponse = await response.json()
      if (typeof data.message === 'string') message = data.message
    } catch { /* fallback */ }
    throw apiError(response, message)
  }
  const data: unknown = await response.json()
  if (!isRepositoryProjectMetadata(data)) throw new GitHubApiError(502, 'Invalid repository project metadata received.')
  return data
}

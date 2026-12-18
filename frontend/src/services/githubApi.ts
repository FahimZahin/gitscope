import type {
  DeveloperProfile,
  ApiErrorResponse,
} from '../types/github'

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
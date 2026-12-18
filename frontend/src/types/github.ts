export interface DeveloperProfile {
  username: string
  name: string
  bio: string | null
  location: string | null
  company: string | null
  blog: string | null
  avatarUrl: string
  profileUrl: string
  publicRepos: number
  publicGists: number
  followers: number
  following: number
  createdAt: string
  updatedAt: string
}

export interface ApiErrorResponse {
  status: number
  message: string
  timestamp: string
}
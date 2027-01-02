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
export interface DeveloperRepository {
  id: number
  name: string
  description: string | null
  language: string | null
  stars: number
  forks: number
  createdAt: string
  updatedAt: string
  fork: boolean
  archived: boolean
  pushedAt?: string | null
  issuesEnabled?: boolean | null
  openItems?: number | null
}

export interface RepositoryOverview {
  repositories: DeveloperRepository[]
  truncated: boolean
}

export interface ContributionDay {
  date: string
  count: number
  level: 0 | 1 | 2 | 3 | 4
}

export interface ContributionCalendar {
  totalContributions: number
  days: ContributionDay[]
}

export interface CommitActivityMonth {
  month: string
  commits: number
  repositories: number
  restrictedContributions: number
  partial: boolean
}

export interface CommitActivity {
  asOf: string
  months: CommitActivityMonth[]
}

export interface OrganizationOverview {
  login: string
  name: string | null
  description: string | null
  publicRepos: number | null
  repositoryOverview: RepositoryOverview
}

export interface OrganizationMembers {
  members: string[]
  truncated: boolean
}

export interface RecommendationFacts {
  loaded: number
  truncated: boolean
  original: number
  archived: number
  reviewable: number
  inactive: number
  unknownPush: number
  missingDescriptions: number
  knownBacklogs: number
  openItems: number
}

export interface RecommendationSnapshot { facts: RecommendationFacts; aiAvailable: boolean }
export interface AiRecommendation { facts: RecommendationFacts; advice: string }

export interface RepositoryCommitHistory {
  branch: string | null
  asOf: string
  truncated: boolean
  commits: { sha: string; headline: string; committedAt: string; authorLogin: string | null }[]
}

export interface RepositoryReleaseHistory {
  asOf: string
  truncated: boolean
  releases: { tag: string; name: string | null; publishedAt: string; prerelease: boolean; assetCount: number }[]
}

export interface RepositoryWorkHistory {
  asOf: string
  counts: { openIssues: number; closedIssues: number; openPulls: number; closedPulls: number; mergedPulls: number }
  issuesTruncated: boolean
  pullsTruncated: boolean
  items: RepositoryWorkItem[]
}
export interface RepositoryWorkItem {
  number: number
  kind: 'ISSUE' | 'PULL'
  title: string
  state: 'OPEN' | 'CLOSED' | 'MERGED'
  draft: boolean
  createdAt: string
  finishedAt: string | null
}

export interface RepositoryLanguageComposition {
  asOf: string
  totalCount: number
  totalBytes: number
  truncated: boolean
  languages: {name: string; bytes: number}[]
}

export interface RepositoryProjectMetadata {
  asOf: string
  license: {name: string; spdxId: string | null; pseudoLicense: boolean} | null
  defaultBranch: string | null
  homepage: string | null
  empty: boolean
  template: boolean
  issuesEnabled: boolean
  pullRequestsEnabled: boolean
  wikiEnabled: boolean
  discussionsEnabled: boolean
  topicCount: number
  topicsTruncated: boolean
  topics: string[]
}

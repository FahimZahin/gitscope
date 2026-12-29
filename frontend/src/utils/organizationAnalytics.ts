import type { OrganizationMembers, OrganizationOverview } from '../types/github'
import { isValidUsername } from './githubUsername.ts'

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const nullableText = (value: unknown) => value === null || typeof value === 'string'
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))

export function isOrganizationOverview(value: unknown): value is OrganizationOverview {
  if (!object(value) || typeof value.login !== 'string' || !isValidUsername(value.login)
    || !nullableText(value.name) || !nullableText(value.description)
    || !(value.publicRepos === null || count(value.publicRepos))) return false
  const overview = value.repositoryOverview
  if (!object(overview) || typeof overview.truncated !== 'boolean' || !Array.isArray(overview.repositories)
    || overview.repositories.length > 300) return false
  const ids = new Set<number>()
  return overview.repositories.every(repo => {
    if (!object(repo) || !count(repo.id) || ids.has(repo.id) || typeof repo.name !== 'string' || !repo.name
      || !nullableText(repo.description) || !nullableText(repo.language) || !count(repo.stars) || !count(repo.forks)
      || !date(repo.createdAt) || !date(repo.updatedAt) || typeof repo.fork !== 'boolean' || typeof repo.archived !== 'boolean') return false
    ids.add(repo.id)
    return true
  })
}

export function isOrganizationMembers(value: unknown): value is OrganizationMembers {
  return object(value) && typeof value.truncated === 'boolean' && Array.isArray(value.members)
    && value.members.length <= 200
    && value.members.every(member => typeof member === 'string' && isValidUsername(member))
    && new Set(value.members.map(member => member.toLowerCase())).size === value.members.length
}

export function filterMembers(members: string[], query: string) {
  const term = query.trim().toLowerCase()
  return members.filter(member => member.toLowerCase().includes(term)).sort((a, b) => a.localeCompare(b))
}

export function toggleMember(selected: string[], member: string, members: string[]): string[] {
  if (!members.includes(member)) return selected
  if (selected.includes(member)) return selected.filter(value => value !== member)
  return selected.length < 2 ? [...selected, member] : selected
}

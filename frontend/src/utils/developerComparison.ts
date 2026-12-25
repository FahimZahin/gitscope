import type { CommitActivity, ContributionCalendar, DeveloperProfile, RepositoryOverview } from '../types/github'
import { summarizeContributions } from './contributionAnalytics.ts'

export type Section<T> =
  | { status: 'pending' | 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'unavailable'; message: string }

interface ComparisonData {
  profile: DeveloperProfile
  repositories: RepositoryOverview
  contributions: ContributionCalendar
  commits: CommitActivity
}

export type SectionKey = keyof ComparisonData
export type ComparisonSide = { username: string } & { [K in SectionKey]: Section<ComparisonData[K]> }
export type ComparisonPair = [ComparisonSide, ComparisonSide]
export type ComparisonFetchers = { [K in SectionKey]: (username: string, signal: AbortSignal) => Promise<ComparisonData[K]> }

const sections: SectionKey[] = ['profile', 'repositories', 'contributions', 'commits']

export function validateComparisonNames(left: string, right: string, validate: (name: string) => boolean) {
  const names: [string, string] = [left.trim(), right.trim()]
  if (!names.every(validate)) return { ok: false, error: 'Enter two valid GitHub usernames.' } as const
  if (names[0].toLowerCase() === names[1].toLowerCase()) return { ok: false, error: 'Choose two different developers.' } as const
  return { ok: true, names } as const
}

export function createComparison(names: [string, string]): ComparisonPair {
  function side(username: string): ComparisonSide {
    return { username, profile: { status: 'pending' }, repositories: { status: 'pending' },
      contributions: { status: 'pending' }, commits: { status: 'pending' } }
  }
  return [side(names[0]), side(names[1])]
}

export function sectionData<T>(section: Section<T>): T | null {
  return section.status === 'ready' ? section.data : null
}

export function comparisonBusy(pair: ComparisonPair) {
  return pair.some((side) => sections.some((key) => side[key].status === 'pending' || side[key].status === 'loading'))
}

/** Requests are serialized, failures isolated, and a rate limit stops remaining calls. */
export async function loadComparison(
  names: [string, string],
  fetchers: ComparisonFetchers,
  signal: AbortSignal,
  onUpdate: (pair: ComparisonPair) => void,
) {
  let pair = createComparison(names)
  let rateLimited = false

  function publish<K extends SectionKey>(index: 0 | 1, key: K, section: Section<ComparisonData[K]>) {
    if (signal.aborted) return
    const next: ComparisonPair = [...pair]
    next[index] = { ...next[index], [key]: section }
    pair = next
    onUpdate(pair)
  }

  async function load<K extends SectionKey>(index: 0 | 1, key: K) {
    if (signal.aborted) return
    if (rateLimited) {
      publish(index, key, { status: 'unavailable', message: 'Skipped because GitHub is rate limited. Try again after your quota resets.' })
      return
    }
    if (key !== 'profile' && pair[index].profile.status !== 'ready') {
      publish(index, key, { status: 'unavailable', message: 'Profile could not be loaded.' })
      return
    }
    publish(index, key, { status: 'loading' })
    try {
      const username = sectionData(pair[index].profile)?.username ?? pair[index].username
      const data = await fetchers[key](username, signal)
      publish(index, key, { status: 'ready', data })
    } catch (reason: unknown) {
      if (signal.aborted) return
      if (typeof reason === 'object' && reason !== null && 'status' in reason && reason.status === 429) rateLimited = true
      publish(index, key, { status: 'unavailable', message: reason instanceof Error ? reason.message : 'Request failed.' })
    }
  }

  for (const key of sections) {
    for (const index of [0, 1] as const) {
      if (signal.aborted) return
      await load(index, key)
    }
  }
}

/** Only compare identical dates present for both profiles. */
export function sharedContributionStats(left: ContributionCalendar | null, right: ContributionCalendar | null) {
  if (!left || !right) return null
  const rightByDate = new Map(right.days.map((day) => [day.date, day]))
  const leftDays = left.days.filter((day) => rightByDate.has(day.date)).sort((a, b) => a.date.localeCompare(b.date))
  if (!leftDays.length) return null
  const rightDays = leftDays.map((day) => rightByDate.get(day.date)!)
  return {
    first: leftDays[0].date,
    last: leftDays[leftDays.length - 1].date,
    dayCount: leftDays.length,
    left: summarizeContributions(leftDays),
    right: summarizeContributions(rightDays),
  }
}

/** Exclude partial months; only compare completed months available for both developers. */
export function sharedCommitMonths(left: CommitActivity | null, right: CommitActivity | null) {
  if (!left || !right) return []
  const rightByMonth = new Map(right.months.filter((month) => !month.partial).map((month) => [month.month, month]))
  return left.months.filter((month) => !month.partial && rightByMonth.has(month.month))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((month) => ({ month: month.month, left: month.commits, right: rightByMonth.get(month.month)!.commits }))
}

export function compareNumber(left: number | null, right: number | null, comparable = true) {
  return comparable && left !== null && right !== null ? left - right : null
}

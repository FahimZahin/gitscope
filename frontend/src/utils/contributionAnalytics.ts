import type { ContributionDay, ContributionCalendar } from '../types/github'

const DAY = 86_400_000
// Match the backend's 54-week bound, allowing GitHub's week-aligned padding.
const MAX_CALENDAR_DAYS = 54 * 7

export function isContributionDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
}

export function summarizeContributions(days: ContributionDay[]) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  let activeDays = 0
  let total = 0
  let streak = 0
  let longestStreak = 0
  let previous = -Infinity
  let bestDay: ContributionDay | null = null
  for (const day of sorted) {
    const timestamp = Date.parse(day.date)
    total += day.count
    if (day.count > 0) {
      activeDays++
      streak = timestamp - previous === DAY ? streak + 1 : 1
      longestStreak = Math.max(longestStreak, streak)
      if (!bestDay || day.count > bestDay.count) bestDay = day
    } else {
      streak = 0
    }
    previous = timestamp
  }
  return { total, activeDays, longestStreak, bestDay }
}

/** Uses UTC date arithmetic, preserves unreported days as null, Sunday–Saturday. */
export function buildContributionWeeks(days: ContributionDay[]) {
  if (!days.length) return []
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const start = Date.parse(sorted[0].date)
  const end = Date.parse(sorted[sorted.length - 1].date)
  const firstSunday = start - new Date(start).getUTCDay() * DAY
  const map = new Map(sorted.map((day) => [day.date, day]))
  const weeks: { date: string; days: (ContributionDay | null)[] }[] = []
  for (let week = firstSunday; week <= end; week += 7 * DAY) {
    weeks.push({
      date: new Date(week).toISOString().slice(0, 10),
      days: Array.from({ length: 7 }, (_, index) =>
        map.get(new Date(week + index * DAY).toISOString().slice(0, 10)) ?? null),
    })
  }
  return weeks
}

export function formatContributionDate(date: string) {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  })
}


export function isContributionCalendar(value: unknown): value is ContributionCalendar {
  if (!value || typeof value !== 'object') return false
  const data = value as ContributionCalendar
  return Number.isSafeInteger(data.totalContributions) && data.totalContributions >= 0
    && Array.isArray(data.days) && data.days.length > 0 && data.days.length <= MAX_CALENDAR_DAYS
    && data.days.every((day) => day && isContributionDate(day.date)
      && Number.isSafeInteger(day.count) && day.count >= 0
      && Number.isInteger(day.level) && day.level >= 0 && day.level <= 4
      && (day.count === 0) === (day.level === 0))
    && new Set(data.days.map((day) => day.date)).size === data.days.length
    && data.days.reduce((total, day) => total + day.count, 0) === data.totalContributions
    && Math.max(...data.days.map((day) => Date.parse(day.date))) - Math.min(...data.days.map((day) => Date.parse(day.date))) < MAX_CALENDAR_DAYS * DAY
}

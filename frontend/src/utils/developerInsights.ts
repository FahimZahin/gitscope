import type { ContributionCalendar, ContributionDay } from '../types/github'
import { isContributionCalendar, summarizeContributions } from './contributionAnalytics.ts'

const DAY = 86_400_000
export type InsightsRange = 30 | 90 | 'all'
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

const dateLabel = (time: number) => new Date(time).toISOString().slice(0, 10)
const countDays = (start: number, end: number) => Math.floor((end - start) / DAY) + 1

function monthLength(month: string) {
  const first = new Date(month + '-01T00:00:00Z')
  const next = new Date(first)
  next.setUTCMonth(next.getUTCMonth() + 1)
  return (next.getTime() - first.getTime()) / DAY
}

/** Summarize reported GitHub calendar activity only; never impute missing days. */
export function buildDeveloperInsights(calendar: ContributionCalendar, range: InsightsRange) {
  if (!isContributionCalendar(calendar)) return null
  const sorted = [...calendar.days].sort((a, b) => a.date.localeCompare(b.date))
  const endTime = Date.parse(sorted[sorted.length - 1].date)
  const startTime = range === 'all' ? Date.parse(sorted[0].date) : endTime - (range - 1) * DAY
  const start = dateLabel(startTime)
  const end = dateLabel(endTime)
  const expectedDays = countDays(startTime, endTime)
  const days = sorted.filter(day => day.date >= start && day.date <= end)
  const byDate = new Map(days.map(day => [day.date, day]))
  const summary = summarizeContributions(days)

  let trailingStreak = 0
  for (let date = endTime; date >= startTime; date -= DAY) {
    const item = byDate.get(dateLabel(date))
    if (!item || item.count === 0) break
    trailingStreak++
  }

  const weekdays = WEEKDAYS.map(name => ({ name, reportedDays: 0, activeDays: 0, total: 0 }))
  const buckets = new Map<string, { expectedDays: number; reportedDays: number; activeDays: number; total: number }>()
  for (let time = startTime; time <= endTime; time += DAY) {
    const date = dateLabel(time)
    const month = date.slice(0, 7)
    const bucket = buckets.get(month) ?? { expectedDays: 0, reportedDays: 0, activeDays: 0, total: 0 }
    bucket.expectedDays++
    const day = byDate.get(date)
    if (day) {
      bucket.reportedDays++
      bucket.activeDays += Number(day.count > 0)
      bucket.total += day.count
      const weekday = weekdays[new Date(time).getUTCDay()]
      weekday.reportedDays++
      weekday.activeDays += Number(day.count > 0)
      weekday.total += day.count
    }
    buckets.set(month, bucket)
  }
  const weekdayStats = weekdays.map(day => ({
    ...day, average: day.reportedDays ? day.total / day.reportedDays : null,
  }))
  const peakAverage = Math.max(0, ...weekdayStats.map(day => day.average ?? 0))
  const peakWeekdays = peakAverage > 0 ? weekdayStats.filter(day => day.average === peakAverage).map(day => day.name) : []

  const months = [...buckets].map(([month, bucket]) => ({
    month,
    expectedDays: bucket.expectedDays,
    reportedDays: bucket.reportedDays,
    activeDays: bucket.activeDays,
    total: bucket.reportedDays ? bucket.total : null,
    // The latest reported day can still change, even when it is a month-end.
    complete: bucket.expectedDays === monthLength(month) && bucket.reportedDays === bucket.expectedDays && month !== end.slice(0, 7),
  }))

  // Compare adjacent equal four-week periods. Exclude the latest day, which may be incomplete.
  // Refuse comparison when either period extends before the selected range or has missing dates.
  let trend: {
    recentStart: string; recentEnd: string; previousStart: string; previousEnd: string;
    recentTotal: number; previousTotal: number; difference: number; percentage: number | null
  } | null = null
  const recentStart = endTime - 28 * DAY
  const previousStart = endTime - 56 * DAY
  if (previousStart >= startTime) {
    const recent: ContributionDay[] = []
    const previous: ContributionDay[] = []
    for (let time = previousStart; time < endTime; time += DAY) {
      const day = byDate.get(dateLabel(time))
      if (day) (time < recentStart ? previous : recent).push(day)
    }
    if (recent.length === 28 && previous.length === 28) {
      const recentTotal = recent.reduce((sum, day) => sum + day.count, 0)
      const previousTotal = previous.reduce((sum, day) => sum + day.count, 0)
      const difference = recentTotal - previousTotal
      trend = {
        recentStart: dateLabel(recentStart), recentEnd: dateLabel(endTime - DAY),
        previousStart: dateLabel(previousStart), previousEnd: dateLabel(recentStart - DAY),
        recentTotal, previousTotal, difference,
        percentage: previousTotal > 0 ? difference / previousTotal * 100 : null,
      }
    }
  }

  return {
    range, start, end, expectedDays, reportedDays: days.length, missingDays: expectedDays - days.length,
    total: summary.total, activeDays: summary.activeDays,
    activeRate: days.length ? summary.activeDays / days.length * 100 : null,
    average: days.length ? summary.total / days.length : null,
    trailingStreak, longestStreak: summary.longestStreak, bestDay: summary.bestDay,
    weekdays: weekdayStats, peakWeekdays, months, trend,
  }
}

export type DeveloperInsights = NonNullable<ReturnType<typeof buildDeveloperInsights>>

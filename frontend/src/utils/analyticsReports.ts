import type { CommitActivity, ContributionCalendar, DeveloperProfile, RepositoryOverview } from '../types/github'
import type { AnalyticsSnapshot } from './analyticsHistory.ts'
import { summarizeRepositories, summarizeLanguages } from './repositoryAnalytics.ts'
import { summarizeContributions } from './contributionAnalytics.ts'
import { summarizeCommitActivity } from './commitAnalytics.ts'
import type { AnalyticsReport, ReportValue } from './reportExport.ts'

function report(title: string, slug: string, notes: string[], columns: AnalyticsReport['columns'], rows: ReportValue[][], now: Date): AnalyticsReport {
  return { title, slug, notes, columns, rows, exportedAt: now.toISOString() }
}
const col = (label: string, weight?: number) => ({ label, weight })

export function profileReport(profile: DeveloperProfile, now = new Date()) {
  return report('Public developer profile - ' + profile.username, profile.username + '-profile',
    ['Public GitHub profile counts from the loaded response.'],
    [col('Metric', 1), col('Value', 2)],
    [['Username', profile.username], ['Display name', profile.name], ['Public repositories', profile.publicRepos],
      ['Followers', profile.followers], ['Following', profile.following], ['Public gists', profile.publicGists],
      ['Joined (UTC)', profile.createdAt]], now)
}

export function repositoryReport(username: string, overview: RepositoryOverview, languagesOnly = false, now = new Date()) {
  const { repositories, truncated } = overview
  const totals = summarizeRepositories(repositories)
  const notes = [truncated ? 'Truncated: up to 300 most recently updated public repositories; totals are for loaded repositories only.'
    : 'All loaded public repositories, including forks and archived projects.',
    'Loaded repositories: ' + repositories.length + '; received stars: ' + totals.stars + '; received forks: ' + totals.forks + '.']
  if (languagesOnly) return report('Primary languages - ' + username, username + '-languages',
    [...notes, 'Percentages use classified loaded repositories, not source-code bytes.'],
    [col('Language', 2), col('Repository count'), col('Percentage (%)')],
    summarizeLanguages(repositories).map((item) => [item.name, item.value, Number(item.percentage.toFixed(2))]), now)
  return report('Public repositories - ' + username, username + '-repositories', notes,
    [col('Repository', 2.2), col('Primary language', 1.4), col('Stars'), col('Forks'), col('Fork'), col('Archived'), col('Created (UTC)', 1.3), col('Updated (UTC)', 1.3)],
    [...repositories].sort((a,b) => b.stars - a.stars || a.name.localeCompare(b.name)).map((item) =>
      [item.name, item.language, item.stars, item.forks, item.fork, item.archived, item.createdAt, item.updatedAt]), now)
}

export function contributionReport(username: string, calendar: ContributionCalendar, now = new Date()) {
  const summary = summarizeContributions(calendar.days)
  return report('Contribution calendar - ' + username, username + '-contributions',
    ['All reported calendar days (UTC); missing days are not invented. Counts reflect visibility to the authenticated viewer, not commits alone.',
      'Total contributions: ' + summary.total + '; active days: ' + summary.activeDays + '; longest streak: ' + summary.longestStreak + ' days.'],
    [col('UTC date'), col('Contribution count'), col('Intensity (0-4)')],
    [...calendar.days].sort((a,b) => a.date.localeCompare(b.date)).map((item) => [item.date, item.count, item.level]), now)
}

export function commitReport(username: string, activity: CommitActivity, period: number, now = new Date()) {
  const months = activity.months.slice(-period)
  const summary = summarizeCommitActivity(months)
  return report('Commit activity - ' + username, username + '-commits-' + period + 'm',
    ['Selected ' + period + ' UTC calendar months. Source as of ' + activity.asOf + '. Current partial month is marked.',
      'GitHub-recognized commit contributions: ' + summary.total + '. Restricted activity is listed separately; not necessarily commits.'],
    [col('UTC month'), col('Commit contributions'), col('Repositories committed to'), col('Restricted activity'), col('Period')],
    months.map((item) => [item.month, item.commits, item.repositories, item.restrictedContributions, item.partial ? 'Month to date' : 'Completed']), now)
}

export function historyReport(username: string, rows: AnalyticsSnapshot[], range: number | null, now = new Date()) {
  return report('Analytics history - ' + username, username + '-history-' + (range === null ? 'all' : range + 'd'),
    [range === null ? 'All retained captured UTC dates.' : 'Captured observations within the last ' + range + ' UTC days.',
      'Only explicitly captured observations; unknown repository totals are blank in CSV and N/A in PDF.'],
    [col('UTC date', 1.2), col('Captured at (UTC)', 1.8), col('Followers'), col('Following'), col('Public repos'), col('Public gists'), col('Received stars'), col('Received forks')],
    rows.map((row) => [row.day, row.capturedAt, row.followers, row.following, row.publicRepos, row.publicGists, row.totalStars, row.totalForks]), now)
}

export interface ComparisonReportSection {
  title: string
  note?: string
  rows: { label: string; left: number | null; right: number | null; comparable?: boolean }[]
}
export function comparisonReport(left: string, right: string, sections: ComparisonReportSection[], now = new Date()) {
  return report('Developer comparison - ' + left + ' vs ' + right, left + '-vs-' + right,
    ['A = ' + left + '; B = ' + right + '. A minus B is a numeric difference, not a quality score.',
      'Blank/N/A means unavailable or not comparable. Repository differences require complete loaded sets. Contributions use shared dates; commits use shared completed months.'],
    [col('Section', 1.2), col('Metric', 1.5), col('A'), col('B'), col('A minus B'), col('Coverage', 2.7)],
    sections.flatMap((section) => section.rows.map((row) => [section.title, row.label, row.left, row.right,
      row.comparable !== false && row.left !== null && row.right !== null ? row.left - row.right : null, section.note ?? null])), now)
}

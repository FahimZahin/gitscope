import type { CommitActivity, ContributionCalendar, DeveloperProfile, RepositoryOverview } from '../types/github'
import type { AnalyticsSnapshot } from './analyticsHistory.ts'
import { summarizeRepositories, summarizeLanguages } from './repositoryAnalytics.ts'
import { summarizeContributions } from './contributionAnalytics.ts'
import { summarizeCommitActivity } from './commitAnalytics.ts'
import type { DeveloperInsights } from './developerInsights.ts'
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

export function developerInsightsReport(username: string, insights: DeveloperInsights, now = new Date()) {
  const rounding = (value: number | null) => value === null ? null : Number(value.toFixed(2))
  const rows: ReportValue[][] = [
    ['Overview', 'Contributions', insights.total, 'Reported counts'],
    ['Overview', 'Active days', insights.activeDays, insights.reportedDays + ' reported days'],
    ['Overview', 'Active-day rate (%)', rounding(insights.activeRate), 'Denominator: reported days'],
    ['Overview', 'Average per day', rounding(insights.average), 'Includes reported zeros'],
    ['Overview', 'Current streak (days)', insights.trailingStreak, 'Ending on latest reported date; within range'],
    ['Overview', 'Longest streak (days)', insights.longestStreak, 'Within selected range'],
    ['Overview', 'Highest day', insights.bestDay?.count ?? null, insights.bestDay?.date ?? 'No active day'],
    ['Overview', 'Highest average weekday', insights.peakWeekdays.join(', ') || null, 'By mean contribution count'],
    ...insights.weekdays.map(row => ['Weekday average', row.name, rounding(row.average), row.total + ' contributions / ' + row.reportedDays + ' reported days']),
    ...insights.months.map(row => ['Monthly count', row.month, row.total, row.reportedDays + '/' + row.expectedDays + ' selected days; ' + (row.complete ? 'Complete' : 'Partial')]),
  ]
  if (insights.trend) {
    const t = insights.trend
    rows.push(['28-day trend', 'Previous period', t.previousTotal, t.previousStart + ' to ' + t.previousEnd],
      ['28-day trend', 'Recent period', t.recentTotal, t.recentStart + ' to ' + t.recentEnd],
      ['28-day trend', 'Difference', t.difference, 'Recent minus previous'],
      ['28-day trend', 'Change (%)', rounding(t.percentage), t.percentage === null ? 'Zero baseline' : 'Relative to previous period'])
  } else rows.push(['28-day trend', 'Comparison', null, 'Insufficient consecutive reported days within selected range'])
  return report('Developer insights - ' + username, username + '-insights-' + insights.range,
    ['Selected dates: ' + insights.start + ' to ' + insights.end + '. Coverage: ' + insights.reportedDays + '/' + insights.expectedDays + ' days.',
      'Missing days are not zero. Latest day may be incomplete; excluded from the 28-day comparison.',
      'Counts reflect contributions visible to the authenticated viewer, not commit counts, working hours, quality or productivity.'],
    [col('Section', 1.25), col('Metric / period', 1.7), col('Value', 1), col('Coverage / context', 2.5)], rows, now)
}

export function repositoryHealthReport(username: string, rows: import('./repositoryHealth.ts').RepositoryHealth[], truncated: boolean, now = new Date()) {
  return report('Repository health - ' + username, username + '-repository-health',
    [truncated ? 'Capped at 300 loaded public repositories; export reflects current filters.' : 'Loaded public repositories; export reflects current filters.',
      'Heuristic: push freshness (80/55/30/10 for age <30/<90/<180/180+ days) plus 20 for description. Archived or unknown push dates are unscored. Not code quality.',
      'Open items combine issues and PRs; unknown values are blank/N/A. Age uses elapsed 24-hour days.'],
    [col('Repository', 2), col('Status'), col('Score'), col('Days since push'), col('Age in days'), col('Days since update'), col('Open issues + PRs'), col('Suggested review', 3)],
    rows.map(row => [row.repository.name, row.status, row.score, row.pushAge, row.age, row.updatedAge, row.openItems, row.recommendations.join(' ')]), now)
}

export function organizationMembersReport(login: string, members: string[], truncated: boolean, now = new Date()) {
  return report('Public organization members - ' + login, login + '-public-members',
    [truncated ? 'Capped at two pages (200 public members); includes matching filtered rows only.' : 'Public membership only; includes matching filtered rows.',
      'Does not include private memberships or establish team assignments, roles, or organization-specific activity.'],
    [col('Public GitHub username', 2), col('Profile URL', 3)],
    members.map(member => [member, 'https://github.com/' + member]), now)
}

export function recommendationsReport(username: string, facts: import('../types/github').RecommendationFacts,
    recommendations: import('./recommendations.ts').Recommendation[], ai: string | null, now = new Date()) {
  const rows: ReportValue[][] = recommendations.map(row => [row.title, row.evidence, row.action])
  if (ai) {
    // Bound each row so a long provider response fits on a PDF page.
    const chunks = ai.match(/[\s\S]{1,500}/gu) ?? []
    chunks.forEach((chunk, index) => rows.push(['AI-generated advice ' + (index + 1) + '/' + chunks.length,
      'Based on aggregate public metadata; verify before acting.', chunk]))
  }
  return report('Developer recommendations - ' + username, username + '-recommendations',
    ['Loaded public repositories: ' + facts.loaded + (facts.truncated ? ' (capped sample)' : '') + '; reviewable non-archived originals: ' + facts.reviewable + '.',
      'No code quality, security or productivity assessment. Unknown values are not zero. AI advice, if included, is independently labeled.'],
    [col('Suggestion', 1.2), col('Evidence', 1.8), col('Action', 3)], rows, now)
}

export function monitorAlertsReport(alerts: import('./repositoryMonitor.ts').RepositoryAlert[], now = new Date()) {
  return report('Repository monitoring alerts', 'repository-alerts',
    ['Manual checks compare observed cached public repository metadata. No background polling or inferred deletions.',
      'Export includes the currently filtered alerts. Open items combine issues and pull requests.'],
    [col('Repository', 1.4), col('Observed at (UTC)', 1.4), col('Change', 3), col('Read', .6)],
    alerts.map(alert => [alert.username + '/' + alert.repositoryName, alert.observedAt, alert.message, alert.read]), now)
}

import ReportExport from '../ui/ReportExport'
import { comparisonReport } from '../../utils/analyticsReports'
import { sectionData, compareNumber, sharedCommitMonths, sharedContributionStats, type ComparisonPair } from '../../utils/developerComparison'
import { summarizeRepositories } from '../../utils/repositoryAnalytics'
import { formatContributionDate } from '../../utils/contributionAnalytics'
import { formatCommitMonth } from '../../utils/commitAnalytics'

type Metric = { label: string; left: number | null; right: number | null; comparable?: boolean }

function count(value: number | null) {
  return value === null ? '—' : value.toLocaleString('en-US')
}

export default function ComparisonMetrics({ pair, busy }: { pair: ComparisonPair; busy: boolean }) {
  const [left, right] = pair
  const leftProfile = sectionData(left.profile)
  const rightProfile = sectionData(right.profile)
  const leftRepos = sectionData(left.repositories)
  const rightRepos = sectionData(right.repositories)
  const leftTotals = leftRepos && summarizeRepositories(leftRepos.repositories)
  const rightTotals = rightRepos && summarizeRepositories(rightRepos.repositories)
  const completeRepos = Boolean(leftRepos && rightRepos && !leftRepos.truncated && !rightRepos.truncated)
  const contributions = sharedContributionStats(sectionData(left.contributions), sectionData(right.contributions))
  const commits = sharedCommitMonths(sectionData(left.commits), sectionData(right.commits))
  const sections: { title: string; note?: string; rows: Metric[] }[] = [
    { title: 'Public profile', rows: [
      { label: 'Public repositories', left: leftProfile?.publicRepos ?? null, right: rightProfile?.publicRepos ?? null },
      { label: 'Followers', left: leftProfile?.followers ?? null, right: rightProfile?.followers ?? null },
      { label: 'Following', left: leftProfile?.following ?? null, right: rightProfile?.following ?? null },
      { label: 'Public gists', left: leftProfile?.publicGists ?? null, right: rightProfile?.publicGists ?? null },
    ] },
    { title: 'Repository analytics', note: completeRepos ? 'All loaded public repositories.' : 'Loaded public repositories only. Differences require complete repository sets on both sides.', rows: [
      { label: 'Repositories loaded', left: leftRepos?.repositories.length ?? null, right: rightRepos?.repositories.length ?? null, comparable: completeRepos },
      { label: 'Stars received', left: leftTotals?.stars ?? null, right: rightTotals?.stars ?? null, comparable: completeRepos },
      { label: 'Forks received', left: leftTotals?.forks ?? null, right: rightTotals?.forks ?? null, comparable: completeRepos },
      { label: 'Original projects', left: leftTotals?.original ?? null, right: rightTotals?.original ?? null, comparable: completeRepos },
      { label: 'Archived projects', left: leftTotals?.archived ?? null, right: rightTotals?.archived ?? null, comparable: completeRepos },
    ] },
    { title: 'Contribution activity', note: contributions
      ? `${contributions.dayCount} shared reported dates, ${formatContributionDate(contributions.first)} – ${formatContributionDate(contributions.last)}. Latest date may be incomplete.`
      : 'Both contribution calendars must be available and share reported dates.', rows: [
      { label: 'All contributions', left: contributions?.left.total ?? null, right: contributions?.right.total ?? null },
      { label: 'Active days', left: contributions?.left.activeDays ?? null, right: contributions?.right.activeDays ?? null },
      { label: 'Longest streak (days)', left: contributions?.left.longestStreak ?? null, right: contributions?.right.longestStreak ?? null },
    ] },
    { title: 'Commit activity', note: commits.length
      ? `${commits.length} shared completed UTC months, ${formatCommitMonth(commits[0].month)} – ${formatCommitMonth(commits[commits.length - 1].month)}.`
      : 'Both commit activity responses must include shared completed months.', rows: [
      { label: 'Commit contributions', left: commits.length ? commits.reduce((sum, row) => sum + row.left, 0) : null,
        right: commits.length ? commits.reduce((sum, row) => sum + row.right, 0) : null },
      { label: 'Active commit months', left: commits.length ? commits.filter((row) => row.left > 0).length : null,
        right: commits.length ? commits.filter((row) => row.right > 0).length : null },
    ] },
  ]

  return (
    <section className="panel overflow-hidden" aria-label="Side-by-side metrics">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
        <div>
        <h2 className="text-lg font-semibold">Metrics comparison</h2>
        <p className="mt-1 text-sm text-muted">Differences show A minus B, not a quality score. A dash means unavailable or not comparable.</p>
        </div>
        <ReportExport disabled={busy || (!leftProfile && !rightProfile)} privateData create={() => comparisonReport(leftProfile?.username ?? left.username, rightProfile?.username ?? right.username, sections)} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="border-y border-border bg-background text-xs text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 sm:px-6">Metric</th>
              <th scope="col" className="max-w-40 break-all px-3 py-3 text-right text-indigo-500">A · @{leftProfile?.username ?? left.username}</th>
              <th scope="col" className="max-w-40 break-all px-3 py-3 text-right text-teal-600 dark:text-teal-400">B · @{rightProfile?.username ?? right.username}</th>
              <th scope="col" className="px-5 py-3 text-right sm:px-6">A − B</th>
            </tr>
          </thead>
          {sections.map(({ title, note, rows }) => (
            <tbody key={title} className="border-t border-border">
              <tr className="bg-background">
                <th scope="rowgroup" colSpan={4} className="px-5 py-3 sm:px-6">
                  <span className="text-sm font-semibold">{title}</span>
                  {note && <p className="mt-1 text-xs font-normal text-muted">{note}</p>}
                </th>
              </tr>
              {rows.map((row) => {
                const difference = compareNumber(row.left, row.right, row.comparable)
                return (
                  <tr key={row.label} className="border-t border-border">
                    <th scope="row" className="px-5 py-3 font-medium text-muted sm:px-6">{row.label}</th>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{count(row.left)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{count(row.right)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-muted sm:px-6">
                      {difference !== null && difference > 0 ? '+' : ''}{count(difference)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  )
}

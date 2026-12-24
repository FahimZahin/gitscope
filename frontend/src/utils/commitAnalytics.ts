import type { CommitActivity, CommitActivityMonth } from '../types/github'

function validCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function isCommitActivity(value: unknown): value is CommitActivity {
  if (!value || typeof value !== 'object') return false
  const data = value as CommitActivity
  if (typeof data.asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(data.asOf)
    || !Number.isFinite(Date.parse(data.asOf))
    || new Date(data.asOf).toISOString().replace('.000Z', 'Z') !== data.asOf
    || !Array.isArray(data.months) || data.months.length !== 12) return false

  const asOf = new Date(data.asOf)
  return data.months.every((row, index) => {
    const expected = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - 11 + index, 1)).toISOString().slice(0, 7)
    return row && row.month === expected && validCount(row.commits)
      && validCount(row.repositories)
      && validCount(row.restrictedContributions) && row.partial === (index === 11)
  })
}

export function formatCommitMonth(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
}

export function summarizeCommitActivity(months: CommitActivityMonth[]) {
  const total = months.reduce((sum, row) => sum + row.commits, 0)
  const activeMonths = months.filter((row) => row.commits > 0).length
  const completeMonths = months.filter((row) => !row.partial)
  const average = completeMonths.length
    ? completeMonths.reduce((sum, row) => sum + row.commits, 0) / completeMonths.length : null
  const peak = months.reduce<CommitActivityMonth | null>((best, row) =>
    row.commits > 0 && (!best || row.commits > best.commits) ? row : best, null)
  const lastComplete = completeMonths.at(-1) ?? null
  const previousComplete = completeMonths.at(-2) ?? null
  const change = lastComplete && previousComplete ? lastComplete.commits - previousComplete.commits : null
  return {
    total, activeMonths, average, peak, lastComplete, previousComplete, change,
    restricted: months.reduce((sum, row) => sum + row.restrictedContributions, 0),
  }
}

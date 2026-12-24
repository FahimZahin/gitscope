import test from 'node:test'
import assert from 'node:assert/strict'
import { isCommitActivity, summarizeCommitActivity, formatCommitMonth } from '../src/utils/commitAnalytics.ts'

const fixture = (asOf = '2026-12-25T12:00:00Z') => {
  const date = new Date(asOf)
  return { asOf, months: Array.from({ length: 12 }, (_, index) => ({
    month: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 11 + index, 1)).toISOString().slice(0, 7),
    commits: index, repositories: index === 0 ? 0 : 1, restrictedContributions: 2, partial: index === 11,
  })) }
}

test('validates ordered UTC months across year boundaries and current partial month', () => {
  const data = fixture('2026-01-01T00:00:00Z')
  assert.equal(data.months[0].month, '2025-02')
  assert.equal(data.months[11].month, '2026-01')
  assert.equal(isCommitActivity(data), true)
  assert.equal(isCommitActivity(fixture('2024-02-29T11:12:13Z')), true)
  assert.equal(formatCommitMonth('2026-01'), "Jan 26")
})

test('rejects missing, duplicate, invalid and incorrectly labelled months', () => {
  const data = fixture()
  assert.equal(isCommitActivity({ ...data, months: data.months.slice(1) }), false)
  assert.equal(isCommitActivity({ ...data, months: [...data.months.slice(0, 11), data.months[0]] }), false)
  assert.equal(isCommitActivity({ ...data, months: data.months.map((row) => ({ ...row, partial: false })) }), false)
  assert.equal(isCommitActivity({ ...data, months: data.months.map((row) => ({ ...row, commits: -1 })) }), false)
  assert.equal(isCommitActivity({ ...data, asOf: '2026-02-30T00:00:00Z' }), false)
})

test('summaries use selected period and exclude partial months from average and comparisons', () => {
  const data = fixture()
  const summary = summarizeCommitActivity(data.months.slice(-3))
  assert.equal(summary.total, 30)
  assert.equal(summary.activeMonths, 3)
  assert.equal(summary.average, 9.5)
  assert.equal(summary.peak.month, '2026-12')
  assert.equal(summary.peak.partial, true)
  assert.equal(summary.lastComplete.month, '2026-11')
  assert.equal(summary.previousComplete.month, '2026-10')
  assert.equal(summary.change, 1)
  assert.equal(summary.restricted, 6)
})

test('zero and partial-only periods avoid misleading averages and peaks', () => {
  const zero = fixture().months.map((row) => ({ ...row, commits: 0, repositories: 0 }))
  const summary = summarizeCommitActivity(zero)
  assert.equal(summary.total, 0)
  assert.equal(summary.activeMonths, 0)
  assert.equal(summary.average, 0)
  assert.equal(summary.peak, null)
  assert.equal(summary.change, 0)
  const partial = summarizeCommitActivity(zero.slice(-1))
  assert.equal(partial.average, null)
  assert.equal(partial.change, null)
})

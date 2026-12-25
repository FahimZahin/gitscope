import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validateComparisonNames, createComparison, comparisonBusy, loadComparison,
  sharedContributionStats, sharedCommitMonths, compareNumber,
} from '../src/utils/developerComparison.ts'

const validate = (name) => /^[a-zA-Z0-9-]+$/.test(name)
const calendar = (days) => ({
  days: days.map(([date, count]) => ({ date, count, level: count ? 1 : 0 })),
  totalContributions: days.reduce((sum, [, count]) => sum + count, 0),
})
const month = (month, commits, partial = false) => ({ month, commits, partial, repositories: 1, restrictedContributions: 0 })

test('trims usernames, rejects invalid names and case-insensitive duplicates', () => {
  assert.deepEqual(validateComparisonNames(' Alice ', 'bob', validate), { ok: true, names: ['Alice', 'bob'] })
  assert.equal(validateComparisonNames('Alice', 'alice', validate).ok, false)
  assert.equal(validateComparisonNames('Alice', '', validate).ok, false)
  assert.equal(validateComparisonNames('Alice', 'bad name', validate).ok, false)
})

test('contribution comparison measures the intersection and preserves zeros and gaps', () => {
  const left = calendar([['2026-01-01', 100], ['2026-01-02', 3], ['2026-01-04', 2]])
  const right = calendar([['2026-01-02', 0], ['2026-01-03', 99], ['2026-01-04', 4]])
  const shared = sharedContributionStats(left, right)
  assert.equal(shared.first, '2026-01-02')
  assert.equal(shared.last, '2026-01-04')
  assert.equal(shared.dayCount, 2)
  assert.equal(shared.left.total, 5)
  assert.equal(shared.right.total, 4)
  assert.equal(shared.left.longestStreak, 1)
  assert.equal(shared.right.activeDays, 1)
  assert.equal(sharedContributionStats(left, null), null)
  assert.equal(sharedContributionStats(left, calendar([['2025-01-01', 1]])), null)
})

test('commit month comparison excludes partial and non-overlapping months', () => {
  const left = { months: [month('2026-01', 9), month('2026-02', 0), month('2026-03', 10)] }
  const right = { months: [month('2026-02', 4), month('2026-03', 3, true)] }
  assert.deepEqual(sharedCommitMonths(left, right), [{ month: '2026-02', left: 0, right: 4 }])
  assert.deepEqual(sharedCommitMonths(left, null), [])
})

test('differences do not confuse unavailable or truncated data with zero', () => {
  assert.equal(compareNumber(0, 4), -4)
  assert.equal(compareNumber(5, 5), 0)
  assert.equal(compareNumber(null, 4), null)
  assert.equal(compareNumber(100, 2, false), null)
})

function mockFetchers(calls, fail = () => null) {
  return Object.fromEntries(['profile', 'repositories', 'contributions', 'commits'].map((key) => [
    key,
    async (username) => {
      calls.push(`${key}:${username}`)
      const error = fail(key, username)
      if (error) throw error
      return key === 'profile' ? { username } : { source: key }
    },
  ]))
}

test('comparison loads progressively in bounded serial order and isolates failures', async () => {
  const calls = []
  const snapshots = []
  await loadComparison(['alice', 'bob'], mockFetchers(calls, (key, username) =>
    key === 'contributions' && username === 'alice' ? new Error('Unavailable') : null),
    new AbortController().signal, (pair) => snapshots.push(pair))
  assert.deepEqual(calls, ['profile:alice', 'profile:bob', 'repositories:alice', 'repositories:bob',
    'contributions:alice', 'contributions:bob', 'commits:alice', 'commits:bob'])
  const result = snapshots.at(-1)
  assert.equal(result[0].contributions.status, 'unavailable')
  assert.equal(result[1].contributions.status, 'ready')
  assert.equal(result[0].commits.status, 'ready')
  assert.equal(comparisonBusy(result), false)
  assert.equal(snapshots[0][0].profile.status, 'loading')
  assert.equal(snapshots[0][0].repositories.status, 'pending')
  assert.equal(comparisonBusy(createComparison(['alice', 'bob'])), true)
})

test('a failed profile skips only that developer and rate limits stop remaining calls', async () => {
  const calls = []
  let result
  await loadComparison(['alice', 'bob'], mockFetchers(calls, (key, username) =>
    key === 'profile' && username === 'alice' ? Object.assign(new Error('Not found'), { status: 404 }) : null),
    new AbortController().signal, (pair) => { result = pair })
  assert.deepEqual(calls, ['profile:alice', 'profile:bob', 'repositories:bob', 'contributions:bob', 'commits:bob'])
  assert.equal(result[0].repositories.status, 'unavailable')
  assert.equal(result[1].commits.status, 'ready')

  calls.length = 0
  await loadComparison(['alice', 'bob'], mockFetchers(calls, (key) =>
    key === 'repositories' ? Object.assign(new Error('Rate limited'), { status: 429 }) : null),
    new AbortController().signal, (pair) => { result = pair })
  assert.deepEqual(calls, ['profile:alice', 'profile:bob', 'repositories:alice'])
  assert.equal(result[0].profile.status, 'ready')
  assert.equal(result[1].commits.status, 'unavailable')
  assert.equal(comparisonBusy(result), false)
})

test('cancellation prevents late responses from overwriting the comparison', async () => {
  const calls = []
  const snapshots = []
  const controller = new AbortController()
  const fetchers = mockFetchers(calls)
  let resolve
  fetchers.profile = () => new Promise((done) => { resolve = done })
  const work = loadComparison(['alice', 'bob'], fetchers, controller.signal, (pair) => snapshots.push(pair))
  controller.abort()
  resolve({ username: 'alice' })
  await work
  assert.equal(snapshots.length, 1)
  assert.equal(snapshots[0][0].profile.status, 'loading')
  assert.deepEqual(calls, [])
})

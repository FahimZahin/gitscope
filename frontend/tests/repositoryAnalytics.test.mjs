import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeLanguages, languageColor } from '../src/utils/repositoryAnalytics.ts'
import {
  summarizeRepositories, filterRepositories, defaultRepositoryFilters, buildRepositoryTimeline,
} from '../src/utils/repositoryAnalytics.ts'

test('summarizes primary languages and excludes unspecified languages', () => {
  const result = summarizeLanguages([
    { language: 'Java' },
    { language: 'TypeScript' },
    { language: 'Java' },
    { language: null },
  ])
  assert.deepEqual(result.map(({ name, value }) => [name, value]), [['Java', 2], ['TypeScript', 1]])
  assert.ok(Math.abs(result[0].percentage - 200 / 3) < 1e-9)
  assert.equal(result[0].color, languageColor('Java'))
})

test('handles zero repositories or no classified languages', () => {
  assert.deepEqual(summarizeLanguages([]), [])
  assert.deepEqual(summarizeLanguages([{ language: null }]), [])
})

test('sorts tied languages consistently', () => {
  assert.deepEqual(summarizeLanguages([{ language: 'Python' }, { language: 'Java' }]).map((item) => item.name), ['Java', 'Python'])
})



const repository = (overrides = {}) => ({
  id: 1, name: 'alpha', language: 'Java', description: null,
  stars: 5, forks: 2, fork: false, archived: false,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z',
  ...overrides,
})

test('aggregates stars, forks, origin and archive status with deterministic top project', () => {
  const beta = repository({ id: 2, name: 'beta', stars: 5, forks: 3, fork: true, archived: true })
  const alpha = repository()
  const result = summarizeRepositories([beta, alpha])
  assert.deepEqual(result, { stars: 10, forks: 5, original: 1, forked: 1, archived: 1, active: 1, top: alpha })
  assert.equal(summarizeRepositories([]).top, null)
})

test('combines filters and sorts without mutating input', () => {
  const rows = [
    repository({ id: 2, name: 'beta', fork: true, language: 'Java', stars: 8 }),
    repository({ id: 1, name: 'alpha', fork: true, language: 'Java', stars: 10 }),
    repository({ id: 3, name: 'gamma', fork: true, archived: true }),
    repository({ id: 4, name: 'delta', language: 'Python' }),
  ]
  const filters = { ...defaultRepositoryFilters, kind: 'forked', language: 'Java', status: 'active', query: ' JAVA ' }
  assert.deepEqual(filterRepositories(rows, filters).map((row) => row.name), ['alpha', 'beta'])
  assert.deepEqual(rows.map((row) => row.name), ['beta', 'alpha', 'gamma', 'delta'])
  assert.deepEqual(filterRepositories(rows, { ...defaultRepositoryFilters, query: 'missing' }), [])
})

test('groups timestamps by UTC month, excludes future dates and fills missing months', () => {
  const rows = buildRepositoryTimeline([
    repository(),
    repository({ createdAt: '2025-01-01T00:00:00Z', updatedAt: '2026-02-28T23:30:00-02:00' }),
    repository({ createdAt: '2026-03-22T00:00:00Z', updatedAt: '2026-03-22T00:00:00Z' }),
  ], 3, new Date('2026-03-15T00:00:00Z'))
  assert.deepEqual(rows.map(({ month, created, lastUpdated }) => [month, created, lastUpdated]), [
    ['2026-01', 1, 0], ['2026-02', 0, 0], ['2026-03', 0, 2],
  ])
})

test('timeline crosses calendar years', () => {
  assert.deepEqual(buildRepositoryTimeline([], 3, new Date('2026-01-15T00:00:00Z')).map((row) => row.month),
    ['2025-11', '2025-12', '2026-01'])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeRepositoryHealth, filterHealth, summarizeHealth } from '../src/utils/repositoryHealth.ts'
import { repositoryHealthReport } from '../src/utils/analyticsReports.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const now = new Date('2026-12-29T12:00:00Z')
const ago = days => new Date(now.getTime() - days * 86400000).toISOString()
const repo = (overrides = {}) => ({ id: 1, name: 'one', description: 'Example', fork: false, archived: false, createdAt: ago(200), updatedAt: ago(1), pushedAt: ago(10), openItems: 2, issuesEnabled: true, ...overrides })
const analyze = (overrides = {}) => analyzeRepositoryHealth(repo(overrides), now)

test('classifies exactly at 30, 90 and 180 elapsed-day thresholds', () => {
  for (const [age, status, score] of [[0,'Recent',100],[29,'Recent',100],[30,'Aging',75],[89,'Aging',75],[90,'Inactive',50],[179,'Inactive',50],[180,'Inactive',30]]) {
    const result = analyze({ pushedAt: ago(age) })
    assert.equal(result.status, status)
    assert.equal(result.score, score)
    assert.equal(result.pushAge, age)
    assert.equal(result.updatedAge, 1)
    assert.equal(result.age, 200)
  }
})
test('does not mistake repository metadata updates for pushes', () => {
  assert.equal(analyze({ pushedAt: ago(150), updatedAt: ago(0) }).status, 'Inactive')
  assert.equal(analyze({ pushedAt: null, updatedAt: ago(0) }).score, null)
})
test('archive status wins and invalid, missing or future timestamps are unknown', () => {
  assert.equal(analyze({ archived: true }).status, 'Archived')
  assert.equal(analyze({ archived: true }).score, null)
  for (const pushedAt of [undefined, null, '', 'bad', ago(-1)]) {
    const row = analyze({ pushedAt })
    assert.equal(row.status, 'Unknown')
    assert.equal(row.score, null)
  }
})
test('description changes score, but stars, fork status and backlog do not', () => {
  assert.equal(analyze({ description: '  ' }).score, 80)
  assert.equal(analyze({ openItems: 9999, fork: true, stars: 100 }).score, 100)
  assert.ok(analyze({ description: null }).recommendations.some(x => /description/.test(x)))
})
test('distinguishes reported zeros from missing counts including disabled issues', () => {
  assert.equal(analyze({ openItems: 0 }).openItems, 0)
  assert.equal(analyze({ openItems: 2, issuesEnabled: false }).openItems, 2)
  for (const openItems of [undefined, null, -1, 1.5, NaN]) assert.equal(analyze({ openItems }).openItems, null)
  const summary = summarizeHealth([analyze({ openItems: 0 }), analyze({ archived: true, openItems: 8 }), analyze({ pushedAt: null, openItems: null })])
  assert.equal(summary.average, 100)
  assert.equal(summary.scored, 1)
  assert.equal(summary.counts.Archived, 1)
  assert.equal(summary.knownBacklogs, 2)
  assert.equal(summary.openItems, 8)
  assert.equal(summarizeHealth([]).average, null)
  assert.equal(summarizeHealth([]).openItems, null)
})
test('filters and sorts non-destructively with unknown values last', () => {
  const rows = [analyze({ name:'A', openItems:null }), analyze({ name:'B', pushedAt:ago(99), openItems: 0 }), analyze({ name:'C', fork:true, openItems: 9 })]
  assert.deepEqual(filterHealth(rows, '', 'All', false, 'backlog').map(x => x.repository.name), ['C','B','A'])
  assert.deepEqual(filterHealth(rows, '', 'All', false, 'attention').map(x => x.repository.name), ['B','A','C'])
  assert.deepEqual(filterHealth(rows, ' b ', 'Inactive', true, 'score').map(x => x.repository.name), ['B'])
  assert.deepEqual(filterHealth(rows, '', 'All', true, 'name').map(x => x.repository.name), ['A','B'])
  assert.deepEqual(rows.map(x => x.repository.name), ['A','B','C'])
})
test('exports filtered health rows with missing data and methodology', () => {
  const report = repositoryHealthReport('example', [analyze({ pushedAt: null, openItems: null })], true, now)
  assert.equal(report.rows.length, 1)
  assert.equal(report.rows[0][2], null)
  assert.equal(report.rows[0][6], null)
  assert.match(report.notes.join(' '), /issues and PRs/)
  assert.match(createCsv(report), /Unknown/)
  assert.ok(createPdf(report).length > 100)
})

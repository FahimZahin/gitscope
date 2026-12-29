import test from 'node:test'
import assert from 'node:assert/strict'
import { isOrganizationOverview, isOrganizationMembers, filterMembers, toggleMember } from '../src/utils/organizationAnalytics.ts'
import { organizationMembersReport } from '../src/utils/analyticsReports.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const repo = { id: 1, name: 'one', description: null, language: 'Java', stars: 5, forks: 2,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z', fork: false, archived: false }
const org = { login: 'example', name: null, description: 'About', publicRepos: 100, repositoryOverview: { repositories: [repo], truncated: true } }
test('accepts an organization with nullable public count and capped repositories', () => {
  assert.ok(isOrganizationOverview(org))
  assert.ok(isOrganizationOverview({ ...org, publicRepos: null }))
  assert.ok(isOrganizationOverview({ ...org, repositoryOverview: { repositories: [], truncated: false } }))
})
test('rejects invalid organization identity, counts, duplicate repositories and timestamps', () => {
  for (const invalid of [{ ...org, login: 'org/name' }, { ...org, publicRepos: -1 },
    { ...org, repositoryOverview: { repositories: [repo, repo], truncated: true } },
    { ...org, repositoryOverview: { repositories: [{ ...repo, updatedAt: 'invalid' }], truncated: true } }]) {
    assert.equal(isOrganizationOverview(invalid), false)
  }
})
test('validates public-member rosters and rejects duplicates, unsupported names and over-cap results', () => {
  assert.ok(isOrganizationMembers({ members: [], truncated: false }))
  assert.ok(isOrganizationMembers({ members: ['Alice','Bob'], truncated: true }))
  for (const members of [['Alice','alice'], ['a/b'], [null], Array.from({ length: 201 }, (_, i) => 'member' + i)]) {
    assert.equal(isOrganizationMembers({ members, truncated: false }), false)
  }
})
test('filters roster case-insensitively without mutation', () => {
  const members = ['Bob', 'Alice', 'Axel']
  assert.deepEqual(filterMembers(members, ' a '), ['Alice', 'Axel'])
  assert.deepEqual(filterMembers(members, ''), ['Alice','Axel','Bob'])
  assert.deepEqual(members, ['Bob','Alice','Axel'])
})
test('comparison selection stays within the roster and caps at two', () => {
  const roster = ['Alice','Bob','Carol']
  let selection = toggleMember([], 'Alice', roster)
  selection = toggleMember(selection, 'Bob', roster)
  assert.deepEqual(selection, ['Alice','Bob'])
  assert.deepEqual(toggleMember(selection, 'Carol', roster), selection)
  assert.deepEqual(toggleMember(selection, 'Alice', roster), ['Bob'])
  assert.deepEqual(toggleMember([], 'Unknown', roster), [])
})
test('public-members report exports only given rows with coverage and scope caveats', () => {
  const report = organizationMembersReport('example', ['Alice'], true, new Date('2026-12-29T00:00:00Z'))
  assert.deepEqual(report.rows, [['Alice','https://github.com/Alice']])
  assert.match(report.notes.join(' '), /private memberships/)
  assert.match(createCsv(report), /Alice/)
  assert.ok(createPdf(report).length > 100)
})

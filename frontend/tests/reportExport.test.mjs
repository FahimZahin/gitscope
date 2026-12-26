import test from 'node:test'
import assert from 'node:assert/strict'
import { createCsv, createPdf, reportFilename } from '../src/utils/reportExport.ts'
import { profileReport, repositoryReport, contributionReport, commitReport, historyReport, comparisonReport } from '../src/utils/analyticsReports.ts'

const now = new Date('2026-12-26T08:00:00Z')
const generic = (rows) => ({
  title: 'Sample report', slug: '../Octocat report', exportedAt: now.toISOString(), notes: ['coverage: all loaded rows'],
  columns: [{ label: 'Name' }, { label: 'Count' }], rows,
})

test('CSV preserves Unicode, commas, embedded quotes, multiline values and nulls', () => {
  const csv = createCsv(generic([['বাংলা, "quoted"\nline', null], ['zero', 0]]))
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('"বাংলা, ""quoted""\nline",""'))
  assert.ok(csv.includes('"zero","0"'))
  assert.ok(csv.endsWith('\r\n'))
})

test('CSV neutralizes formula-like text and leaves genuine negative numbers numeric', () => {
  for (const value of ['=1+1', '+command', '-value', '@name', '  =formula', '\t=formula', '\r=formula', '\ntext', '＝formula', '\u0000=1']) {
    assert.ok(createCsv(generic([[value, -5]])).includes(',"\'' + value.replaceAll('\u0000', '') + '","-5"'), value)
  }
  assert.equal(reportFilename(generic([]), 'csv'), 'gitscope-octocat-report-2026-12-26.csv')
})

test('CSV empty datasets include an explicit zero record count and the full context', () => {
  const csv = createCsv(generic([]))
  assert.ok(csv.includes('"0","coverage: all loaded rows","",""'))
  assert.throws(() => createCsv(generic([['wrong column count']])), /Invalid report/)
})

test('PDF has valid ASCII byte offsets, stream lengths, repeated headers and escaped text', () => {
  const report = generic(Array.from({ length: 100 }, (_, index) => ['Name (test) \\ José বাংলা ' + index, index]))
  const bytes = createPdf(report)
  const pdf = new TextDecoder().decode(bytes)
  assert.equal(bytes.length, pdf.length)
  assert.ok(pdf.startsWith('%PDF-1.4'))
  assert.ok(pdf.includes('Name \\(test\\) \\\\ Jos\\351'))
  assert.ok(!pdf.includes('বাংলা'))
  const count = Number(pdf.match(/\/Type \/Pages \/Count (\d+)/)[1])
  assert.ok(count > 1)
  assert.equal((pdf.match(/\(Name\) Tj/g) ?? []).length, count)
  const offset = Number(pdf.match(/startxref\n(\d+)/)[1])
  assert.equal(pdf.slice(offset, offset + 4), 'xref')
  const entries = pdf.slice(offset).split('\n').slice(3, 3 + 4 + count * 2)
  for (let i = 0; i < entries.length; i++) {
    const objOffset = Number(entries[i].slice(0, 10))
    assert.ok(pdf.slice(objOffset).startsWith((i + 1) + ' 0 obj'))
  }
  for (const stream of pdf.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g)) {
    assert.equal(Number(stream[1]), stream[2].length)
  }
  assert.ok(pdf.includes('Page ' + count))
})

test('repository and language reports preserve cap caveats and cover all loaded rows', () => {
  const overview = { truncated: true, repositories: [
    { name: 'one', language: 'Java', stars: 2, forks: 1, fork: false, archived: false, createdAt: now.toISOString(), updatedAt: now.toISOString() },
    { name: 'two', language: null, stars: 10, forks: 2, fork: true, archived: true, createdAt: now.toISOString(), updatedAt: now.toISOString() },
  ] }
  const report = repositoryReport('Octocat', overview, false, now)
  assert.match(report.notes[0], /Truncated/)
  assert.equal(report.rows[0][0], 'two')
  assert.equal(report.rows[1][2], 2)
  assert.deepEqual(repositoryReport('Octocat', overview, true, now).rows, [['Java', 1, 100]])
  assert.equal(overview.repositories[0].name, 'one')
})

test('activity exports retain exact UTC observations and selected commit period', () => {
  const calendar = { totalContributions: 5, days: [{ date: '2026-12-26', count: 3, level: 2 }, { date: '2026-12-24', count: 2, level: 1 }] }
  assert.deepEqual(contributionReport('Octocat', calendar, now).rows, [['2026-12-24', 2, 1], ['2026-12-26', 3, 2]])
  const activity = { asOf: now.toISOString(), months: Array.from({ length: 12 }, (_, index) => ({
    month: '2026-' + String(index + 1).padStart(2, '0'), commits: index, repositories: 1, restrictedContributions: 2, partial: index === 11,
  })) }
  const report = commitReport('Octocat', activity, 3, now)
  assert.equal(report.rows.length, 3)
  assert.equal(report.rows[2][4], 'Month to date')
  assert.equal(report.rows[0][3], 2)
})

test('history and comparison keep unknowns unavailable instead of converting to zero', () => {
  const history = historyReport('Octocat', [{ day: '2026-12-26', capturedAt: now.toISOString(), followers: 0,
    following: 1, publicRepos: 2, publicGists: 0, totalStars: null, totalForks: null }], 30, now)
  assert.deepEqual(history.rows[0].slice(-2), [null, null])
  const comparison = comparisonReport('A', 'B', [{ title: 'Repository analytics', note: 'Truncated', rows: [
    { label: 'Stars', left: 10, right: 4, comparable: false },
    { label: 'Followers', left: 2, right: 4 },
    { label: 'Gists', left: null, right: 0 },
  ] }], now)
  assert.deepEqual(comparison.rows.map((row) => row[4]), [null, -2, null])
  assert.equal(comparison.rows[0][5], 'Truncated')
})

test('profile export uses a narrow public field allowlist', () => {
  const profile = profileReport({ username: 'Octocat', name: 'Octocat', followers: 1, following: 0,
    publicRepos: 2, publicGists: 0, createdAt: now.toISOString(), token: 'DO-NOT-EXPORT', csrfToken: 'NEVER' }, now)
  assert.doesNotMatch(createCsv(profile), /DO-NOT-EXPORT|NEVER/)
  assert.doesNotMatch(new TextDecoder().decode(createPdf(profile)), /DO-NOT-EXPORT|NEVER/)
})

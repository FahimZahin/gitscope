import test from 'node:test'
import assert from 'node:assert/strict'
import { filterHistory, historyChange, isHistoryView } from '../src/utils/analyticsHistory.ts'
import { requestHistory } from '../src/services/analyticsHistory.ts'

const row = (day, followers = 5, totalStars = null) => ({
  username: 'Octocat', day, capturedAt: day + 'T00:00:00Z',
  followers, following: 0, publicRepos: 2, publicGists: 0, totalStars, totalForks: totalStars === null ? null : 0,
})
const view = (snapshots) => ({ trackedUsers: ['octocat'], snapshots })

test('validates UTC dates, ordering, owner-selected series and incomplete metrics', () => {
  assert.equal(isHistoryView(view([row('2026-12-20'), row('2026-12-26', 7, 0)]), 'octocat'), true)
  assert.equal(isHistoryView(view([row('2026-02-30')]), 'octocat'), false)
  assert.equal(isHistoryView(view([row('2026-12-20'), row('2026-12-20')]), 'octocat'), false)
  assert.equal(isHistoryView(view([row('2026-12-20')]), 'other'), false)
  assert.equal(isHistoryView(view([{ ...row('2026-12-20'), totalForks: 1 }]), 'octocat'), false)
  assert.equal(isHistoryView(view([row('2026-12-20', -1)]), 'octocat'), false)
})

test('range uses UTC dates and preserves observation gaps', () => {
  const rows = [row('2026-11-27'), row('2026-11-28'), row('2026-12-26'), row('2026-12-27')]
  assert.deepEqual(filterHistory(rows, 30, new Date('2026-12-26T23:59:00Z')).map((item) => item.day), ['2026-11-27', '2026-11-28', '2026-12-26'])
  assert.equal(filterHistory(rows, null).length, 4)
})

test('changes use observed endpoints and never convert missing counts to zero', () => {
  const rows = [row('2026-12-20', 5, null), row('2026-12-26', 2, 0)]
  assert.equal(historyChange(rows, 'followers'), -3)
  assert.equal(historyChange(rows, 'totalStars'), null)
  assert.equal(historyChange([rows[1]], 'followers'), null)
  assert.equal(historyChange([row('2026-12-20', 0, 0), rows[1]], 'totalStars'), 0)
})

test('capture sends only validated username and CSRF, not client metrics or owner IDs', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/analytics-history/Octocat')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-GitScope-CSRF'], 'csrf')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.body, undefined)
    return new Response(JSON.stringify(view([row('2026-12-26')])), { status: 200 })
  })
  assert.equal((await requestHistory('csrf', 'Octocat', 'POST')).snapshots.length, 1)
  await assert.rejects(requestHistory('csrf', '../bad', 'GET'), /valid GitHub username/)
})

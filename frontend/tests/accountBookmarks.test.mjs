import test from 'node:test'
import assert from 'node:assert/strict'
import { requestAccountBookmarks } from '../src/services/accountBookmarks.ts'

const bookmark = { username: 'Octocat', name: 'Octocat', avatarUrl: null, savedAt: '2026-12-26T00:00:00Z' }

test('account bookmark requests send session CSRF, never owner IDs or tokens in the body', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/saved-profiles/Octocat')
    assert.equal(options.method, 'PUT')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.headers['X-GitScope-CSRF'], 'csrf-example')
    assert.deepEqual(JSON.parse(options.body), { name: 'Octocat', avatarUrl: null })
    return new Response(JSON.stringify([bookmark]), { status: 200 })
  })
  assert.deepEqual(await requestAccountBookmarks('csrf-example', 'PUT', 'Octocat', {
    username: 'Octocat', name: 'Octocat', avatarUrl: 'https://example.com/unsafe', owner: 42,
  }), [{ ...bookmark, savedAt: '2026-12-26T00:00:00.000Z' }])
})

test('loads database bookmarks and rejects malformed or duplicate responses', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/saved-profiles')
    assert.equal(options.method, 'GET')
    return new Response(JSON.stringify([bookmark, bookmark]), { status: 200 })
  })
  await assert.rejects(requestAccountBookmarks('csrf', 'GET'), /Invalid account bookmark/)
  mock.mock.mockImplementation(async () => new Response(JSON.stringify({ error: true }), { status: 200 }))
  await assert.rejects(requestAccountBookmarks('csrf', 'GET'), /Invalid account bookmark/)
})

test('database or session failures are explicit, never silently converted to empty bookmarks', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  await assert.rejects(requestAccountBookmarks('csrf', 'GET'), /PostgreSQL/)
  mock.mock.mockImplementation(async () => new Response(null, { status: 403 }))
  await assert.rejects(requestAccountBookmarks('csrf', 'DELETE', 'Octocat'), /session changed/)
  mock.mock.mockImplementation(async () => new Response(null, { status: 409 }))
  await assert.rejects(requestAccountBookmarks('csrf', 'PUT', 'Octocat', bookmark), /100/)
  await assert.rejects(requestAccountBookmarks('csrf', 'DELETE', '../bad'), /Invalid profile username/)
})

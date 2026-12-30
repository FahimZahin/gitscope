import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const publicFile = path => new URL('../public/' + path, import.meta.url)

test('install manifest uses a same-origin root scope and correctly sized PNG icons', async () => {
  const manifest = JSON.parse(await readFile(publicFile('manifest.webmanifest'), 'utf8'))
  assert.equal(manifest.id, '/')
  assert.equal(manifest.scope, '/')
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.name, 'GitScope — Developer Analytics')
  assert.deepEqual(manifest.icons.map(icon => [icon.sizes, icon.purpose]), [
    ['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable'],
  ])
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^\/pwa\/icon-[a-z0-9-]+\.png$/)
    const bytes = await readFile(publicFile(icon.src.slice(1)))
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    const [width, height] = icon.sizes.split('x').map(Number)
    assert.equal(bytes.readUInt32BE(16), width)
    assert.equal(bytes.readUInt32BE(20), height)
  }
})

test('offline document is standalone and explicitly offers reconnection rather than stale data', async () => {
  const html = await readFile(publicFile('offline.html'), 'utf8')
  assert.match(html, /<title>GitScope — Connection unavailable<\/title>/)
  assert.match(html, /href="\/">Try again/)
  assert.doesNotMatch(html, /<script|<iframe|<img|<link|https?:\/\//i)
  assert.match(html, /No private account data or analytics responses are saved/)
})

test('worker intercepts only clean dashboard navigations and never substitutes a server HTTP error', async () => {
  const { runInNewContext } = await import('node:vm')
  const callbacks = new Map()
  const fallback = new Response('offline')
  const online = new Response('unavailable', { status: 503 })
  let network = true
  let cacheMatches = 0
  runInNewContext(await readFile(publicFile('sw.js'), 'utf8'), {
    self: { location: { origin: 'https://gitscope.example' }, addEventListener: (name, handler) => callbacks.set(name, handler) },
    URL,
    fetch: async (_, options) => {
      assert.equal(options.cache, 'no-store')
      if (!network) throw new Error('Network unavailable')
      return online
    },
    caches: { open: async name => {
      assert.equal(name, 'gitscope-offline-v1')
      return { match: async path => { assert.equal(path, '/offline.html'); cacheMatches++; return fallback } }
    } },
  })
  const dispatch = (path, method = 'GET', mode = 'navigate') => {
    let result
    callbacks.get('fetch')({
      request: { url: new URL(path, 'https://gitscope.example').href, method, mode },
      respondWith: response => { result = response },
    })
    return result
  }
  for (const path of ['/api/auth/session', '/api/auth/github/callback', '/api/repository-monitor', '/actuator/health', '/assets/main.js', '/?auth=success', '/index.html?foo=1', 'https://github.com/']) {
    assert.equal(dispatch(path), undefined, path)
  }
  assert.equal(dispatch('/', 'POST'), undefined)
  assert.equal(dispatch('/', 'GET', 'cors'), undefined)
  assert.equal(await dispatch('/'), online)
  assert.equal(cacheMatches, 0)
  network = false
  assert.equal(await dispatch('/index.html'), fallback)
  assert.equal(cacheMatches, 1)
})

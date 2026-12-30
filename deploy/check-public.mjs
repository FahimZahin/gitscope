import { pathToFileURL } from 'node:url'

function requireCondition(condition, message) {
  if (!condition) throw new Error(message)
}
export function parsePublicOrigin(value) {
  let url
  try { url = new URL(value) } catch { throw new Error('Enter the HTTPS deployment origin.') }
  requireCondition(url.protocol === 'https:' && !url.username && !url.password
    && url.pathname === '/' && !url.search && !url.hash, 'Use an HTTPS origin without a path, credentials, query or fragment.')
  return url.origin
}

// Only requests the supplied service, never follows redirects or completes OAuth.
export async function verifyPublicDeployment(value, { fetcher = fetch, report = console.log } = {}) {
  const origin = parsePublicOrigin(value)
  async function get(path, secure = true) {
    const target = new URL(path, origin)
    requireCondition(target.origin === origin, 'Unexpected cross-origin request.')
    if (!secure) target.protocol = 'http:'
    try {
      return await fetcher(target.href, { redirect: 'manual', signal: AbortSignal.timeout(90000) })
    } catch {
      throw new Error('Request failed: check DNS, TLS and service availability.')
    }
  }
  function assertNoStore(response) {
    requireCondition(/\bno-store\b/i.test(response.headers.get('cache-control') ?? ''), 'API response is missing no-store.')
  }

  const http = await get('/', false)
  requireCondition([301,302,307,308].includes(http.status), 'HTTP must redirect to HTTPS.')
  requireCondition(http.headers.get('location') === origin + '/', 'HTTP redirect must target the exact HTTPS origin.')
  report('PASS: HTTP redirects to HTTPS.')

  const page = await get('/')
  requireCondition(page.ok && /text\/html/i.test(page.headers.get('content-type') ?? ''), 'Homepage did not return HTML.')
  requireCondition(/max-age=[1-9]\d*/i.test(page.headers.get('strict-transport-security') ?? ''), 'HSTS is missing.')
  requireCondition(page.headers.get('x-content-type-options')?.toLowerCase() === 'nosniff', 'Content type protection is missing.')
  requireCondition(page.headers.get('x-frame-options')?.toUpperCase() === 'DENY'
    && /frame-ancestors\s+'none'/i.test(page.headers.get('content-security-policy') ?? ''), 'Frame protection is missing.')
  const markup = await page.text()
  requireCondition(/<div\s+id=["']root["']/i.test(markup), 'GitScope frontend root was not found.')
  const asset = /<script\b[^>]*\bsrc=["'](\/assets\/[A-Za-z0-9_.-]+\.js)["']/i.exec(markup)?.[1]
  requireCondition(asset, 'Built JavaScript asset not found.')
  const js = await get(asset)
  requireCondition(js.ok && /javascript|ecmascript/i.test(js.headers.get('content-type') ?? ''), 'Built JavaScript did not load.')
  await js.body?.cancel()
  report('PASS: GitScope frontend, assets and security headers.')

  const health = await get('/actuator/health')
  requireCondition(health.ok && (await health.json()).status === 'UP', 'Application health is not UP.')
  report('PASS: Application health.')

  const session = await get('/api/auth/session')
  requireCondition(session.ok, 'Session endpoint unavailable.')
  assertNoStore(session)
  const data = await session.json()
  requireCondition(data.configured === true && data.databaseEnabled === true && data.authenticated === false
    && data.mode === 'anonymous' && data.csrfToken === null, 'Expected a configured OAuth/database and fresh anonymous session.')
  report('PASS: OAuth and PostgreSQL configured; anonymous session isolated.')

  const protectedRoute = await get('/api/repository-monitor')
  requireCondition(protectedRoute.status === 401 && (await protectedRoute.json()).status === 401, 'Protected route must reject anonymous access.')
  assertNoStore(protectedRoute)
  report('PASS: Protected endpoint requires authentication.')

  const login = await get('/api/auth/github/login')
  requireCondition([302,303,307].includes(login.status), 'OAuth login did not return a redirect.')
  assertNoStore(login)
  let redirect
  try { redirect = new URL(login.headers.get('location')) } catch { throw new Error('Malformed OAuth redirect.') }
  requireCondition(redirect.origin === 'https://github.com' && redirect.pathname === '/login/oauth/authorize'
    && !redirect.username && !redirect.password, 'Unexpected OAuth authorization destination.')
  requireCondition(redirect.searchParams.get('redirect_uri') === origin + '/api/auth/github/callback',
    'OAuth callback does not match the deployed HTTPS origin.')
  requireCondition(redirect.searchParams.get('client_id') && redirect.searchParams.get('state')
    && redirect.searchParams.get('code_challenge') && redirect.searchParams.get('code_challenge_method') === 'S256',
    'OAuth state or PKCE is missing.')
  const cookie = login.headers.getSetCookie().find(value => /^JSESSIONID=/i.test(value))
  requireCondition(cookie && /;\s*Secure(?:;|$)/i.test(cookie) && /;\s*HttpOnly(?:;|$)/i.test(cookie)
    && /;\s*SameSite=Lax(?:;|$)/i.test(cookie), 'OAuth session cookie is not Secure, HttpOnly and SameSite=Lax.')
  report('PASS: OAuth callback, PKCE and secure session cookie.')
  report('Public deployment smoke tests passed. Complete a real login and persistence check manually.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyPublicDeployment(process.argv[2]).catch(error => {
    // Do not dump response bodies, OAuth URLs, cookies or stack traces.
    console.error('Deployment verification failed: ' + (error instanceof SyntaxError ? 'Invalid JSON response.' : error.message))
    process.exitCode = 1
  })
}

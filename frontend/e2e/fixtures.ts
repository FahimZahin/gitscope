import { test as base, expect } from '@playwright/test'

const date = '2026-05-15T00:00:00Z'
const profile = (username: string) => ({
  username, name: username === 'FahimZahin' ? 'Fixture Developer' : 'Second Developer',
  bio: 'Public test profile', location: null, company: null, blog: null,
  avatarUrl: '/fixture-avatar.png', profileUrl: 'https://github.com/' + username,
  publicRepos: 2, publicGists: 0, followers: 5, following: 0, createdAt: date, updatedAt: date,
})
const repositories = { truncated: false, repositories: [
  {id: 1, name:'sample-api', description:'Example API', language:'Java', stars:8, forks:1, fork:false, archived:false, createdAt:date, updatedAt:date, pushedAt:date, issuesEnabled:true, openItems:1},
  {id: 2, name:'sample-ui', description:'Example frontend', language:'TypeScript', stars:2, forks:0, fork:false, archived:false, createdAt:date, updatedAt:date, pushedAt:date, issuesEnabled:true, openItems:0},
] }

export const test = base.extend<{ mockedApi: { calls: string[] } }>({
  mockedApi: [async ({ page, context }, use) => {
    const unexpected: string[] = [], calls: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== 'http://127.0.0.1:4173') {
        unexpected.push('External request: ' + url.origin)
        await route.abort()
        return
      }
      if (url.pathname === '/fixture-avatar.png') {
        await route.fulfill({ contentType:'image/png', body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA2kAAAAASUVORK5CYII=', 'base64') })
        return
      }
      if (!url.pathname.startsWith('/api/')) { await route.continue(); return }
      calls.push(url.pathname)
      if (route.request().method() !== 'GET') {
        unexpected.push('Unexpected write: ' + url.pathname)
        await route.fulfill({status:405,json:{message:'Fixture is read-only'}})
        return
      }
      if (url.pathname === '/api/auth/session') {
        await route.fulfill({ json: { configured: true, authenticated: false, databaseEnabled:true, mode:'anonymous', username:null, name:null, avatarUrl:null, csrfToken:null } })
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-api/commits') {
        await route.fulfill({json:{branch:'main',asOf:'2027-01-01T00:00:00Z',truncated:true,commits:[
          {sha:'a'.repeat(40),headline:'Add API endpoint',committedAt:'2026-12-31T12:00:00Z',authorLogin:'FahimZahin'},
          {sha:'b'.repeat(40),headline:'Fix tests',committedAt:'2026-12-30T12:00:00Z',authorLogin:null}
        ]}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-ui/commits') {
        await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-api/releases') {
        await route.fulfill({json:{asOf:'2027-01-02T00:00:00Z',truncated:true,releases:[
          {tag:'v2.0.0-rc',name:'Release candidate',publishedAt:'2027-01-01T00:00:00Z',prerelease:true,assetCount:1},
          {tag:'v1.0.0',name:'First release',publishedAt:'2026-12-01T00:00:00Z',prerelease:false,assetCount:3}
        ]}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-ui/releases') {
        await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-api/metadata') {
        await route.fulfill({json:{asOf:'2027-01-02T00:00:00Z',license:{name:'MIT License',spdxId:'MIT',pseudoLicense:false},
          defaultBranch:'main',homepage:'https://example.org',empty:false,template:true,issuesEnabled:true,pullRequestsEnabled:true,
          wikiEnabled:false,discussionsEnabled:false,topicCount:2,topicsTruncated:false,topics:['java','spring']}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-ui/metadata') {
        await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-api/languages') {
        await route.fulfill({json:{asOf:'2027-01-02T00:00:00Z',totalCount:2,totalBytes:1000,truncated:false,languages:[{name:'Java',bytes:750},{name:'CSS',bytes:250}]}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-ui/languages') {
        await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-api/work') {
        await route.fulfill({json:{asOf:'2027-01-02T00:00:00Z',counts:{openIssues:5,closedIssues:9,openPulls:2,closedPulls:1,mergedPulls:3},issuesTruncated:true,pullsTruncated:false,items:[
          {number:1,kind:'ISSUE',title:'Fix bug',state:'CLOSED',draft:false,createdAt:'2026-12-20T00:00:00Z',finishedAt:'2026-12-22T00:00:00Z'},
          {number:2,kind:'PULL',title:'Ship feature',state:'MERGED',draft:false,createdAt:'2026-12-22T00:00:00Z',finishedAt:'2026-12-26T00:00:00Z'}
        ]}})
        return
      }
      if (url.pathname === '/api/v1/github/repositories/FahimZahin/sample-ui/work') {
        await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}})
        return
      }
      const match = /^\/api\/v1\/github\/users\/([^/]+)(?:\/(repositories|contributions))?$/.exec(url.pathname)
      if (match) {
        const [,username,kind] = match
        if (username === 'missing-user') { await route.fulfill({status:404,json:{message:'Not found'}}); return }
        if (username === 'limited-user') { await route.fulfill({status:429,headers:{'Retry-After':'120','X-GitScope-Rate-Limit':'github'},json:{message:'Rate limited'}}); return }
        if (username === 'FahimZahin' || username === 'second-user') {
          await route.fulfill({ json: kind === 'repositories' ? repositories : kind === 'contributions' ? { totalContributions:3, days:[{date:'2026-12-28',count:3,level:2},{date:'2026-12-29',count:0,level:0}] } : profile(username) })
          return
        }
      }
      unexpected.push(url.pathname)
      await route.fulfill({status:500,json:{message:'Unexpected mocked API route'}})
    })
    await use({calls})
    expect(unexpected, 'All network traffic must be local and API requests explicitly mocked').toEqual([])
    expect(errors, 'Uncaught browser errors').toEqual([])
  }, { auto:true }],
})

export { expect }

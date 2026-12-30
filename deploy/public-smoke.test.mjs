import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePublicOrigin, verifyPublicDeployment } from './check-public.mjs'

const origin = 'https://app.example.com'
const noStore = { 'Cache-Control': 'no-store' }
const json = (body, status=200, headers={}) => Response.json(body, {status, headers:{...noStore,...headers}})
const redirects = (callback = origin + '/api/auth/github/callback', cookie = 'JSESSIONID=fixture; Path=/; Secure; HttpOnly; SameSite=Lax') => {
  const url = new URL('https://github.com/login/oauth/authorize')
  for (const [key,value] of Object.entries({client_id:'fixture',state:'fixture-state',code_challenge:'fixture-challenge',code_challenge_method:'S256',redirect_uri:callback})) url.searchParams.set(key,value)
  return new Response(null,{status:302,headers:{...noStore,location:url.href,'set-cookie':cookie}})
}
function fixture(overrides = {}) {
  const calls = []
  const responses = {
    'http://app.example.com/': () => new Response(null,{status:301,headers:{location:origin+'/'}}),
    [origin+'/']: () => new Response('<script type="module" src="/assets/main.js"></script><div id="root"></div>',{headers:{'content-type':'text/html','strict-transport-security':'max-age=31536000','x-content-type-options':'nosniff','x-frame-options':'DENY','content-security-policy':"frame-ancestors 'none'"}}),
    [origin+'/assets/main.js']: () => new Response('fixture',{headers:{'content-type':'application/javascript'}}),
    [origin+'/actuator/health']: () => json({status:'UP'}),
    [origin+'/api/auth/session']: () => json({configured:true,authenticated:false,databaseEnabled:true,mode:'anonymous',csrfToken:null}),
    [origin+'/api/repository-monitor']: () => json({status:401},401),
    [origin+'/api/auth/github/login']: () => redirects(),
    ...overrides,
  }
  return {calls, fetcher: async (url,options) => {
    calls.push(url)
    assert.equal(options.redirect,'manual')
    assert.ok(responses[url], 'Unexpected request')
    return responses[url]()
  },report:()=>{}}
}

test('accepts only an HTTPS origin, rejects credentials and extra paths',()=>{
  assert.equal(parsePublicOrigin(origin+'/'),origin)
  for(const value of [undefined,'http://example.com','https://user:pass@example.com','https://example.com/path','https://example.com/?secret=1','https://example.com/#x']) {
    assert.throws(()=>parsePublicOrigin(value))
  }
})
test('checks seven requests without following OAuth or contacting GitHub',async()=>{
  const f=fixture()
  await verifyPublicDeployment(origin,f)
  assert.equal(f.calls.length,7)
  assert.ok(f.calls.every(url=>new URL(url).hostname==='app.example.com'))
})
test('rejects insecure or cross-origin HTTP redirects',async()=>{
  await assert.rejects(verifyPublicDeployment(origin,fixture({'http://app.example.com/':()=>new Response(null,{status:302,headers:{location:'https://other.example.com/'}})})),/exact HTTPS origin/)
})
test('rejects an unhealthy deployment',async()=>{
  await assert.rejects(verifyPublicDeployment(origin,fixture({[origin+'/actuator/health']:()=>json({status:'DOWN'},503)})),/health is not UP/)
})
test('rejects anonymous session with incomplete OAuth or missing database',async()=>{
  await assert.rejects(verifyPublicDeployment(origin,fixture({[origin+'/api/auth/session']:()=>json({configured:false,databaseEnabled:true,authenticated:false})})),/configured OAuth/)
})
test('rejects a protected endpoint exposed to anonymous users',async()=>{
  await assert.rejects(verifyPublicDeployment(origin,fixture({[origin+'/api/repository-monitor']:()=>json({watches:[]})})),/reject anonymous/)
})
test('rejects mismatched callback and insecure cookies without following redirect',async()=>{
  const route=origin+'/api/auth/github/login'
  await assert.rejects(verifyPublicDeployment(origin,fixture({[route]:()=>redirects('https://other.example.com/api/auth/github/callback')})),/callback does not match/)
  await assert.rejects(verifyPublicDeployment(origin,fixture({[route]:()=>redirects(origin+'/api/auth/github/callback','JSESSIONID=fixture; HttpOnly; SameSite=Lax')})),/cookie is not Secure/)
})

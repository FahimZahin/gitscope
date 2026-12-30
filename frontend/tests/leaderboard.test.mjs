import test from 'node:test'
import assert from 'node:assert/strict'
import { addLeaderboardName,validLeaderboardNames,contributionWindow,leaderboardValue,rankLeaderboard,createLeaderboard,loadLeaderboard,leaderboardReport } from '../src/utils/leaderboard.ts'
import { createPdf,createCsv } from '../src/utils/reportExport.ts'

const asOf='2026-12-29T17:00:00Z'
const profile=(username='example',overrides={})=>({username,name:username,followers:5,publicRepos:2,...overrides})
const repo=(id,stars=0,forks=0)=>({id,stars,forks})
const overview=(repositories,truncated=false)=>({repositories,truncated})
const calendar=(n=90)=>({days:Array.from({length:n},(_,i)=>({date:new Date(Date.parse('2026-09-30T00:00:00Z')+86400000*i).toISOString().slice(0,10),count:1,level:1}))})
const result=(metric, data, repos=null, days=null)=>leaderboardValue(metric,data,repos,days,asOf)
const row=(username,value,status='ready')=>({username,name:null,value,status,reason:''})

test('validates and limits distinct case-insensitive cohort names without mutation',()=>{
  const names=['example']
  assert.deepEqual(addLeaderboardName(names,' other '),{ok:true,names:['example','other']})
  assert.deepEqual(names,['example'])
  assert.equal(addLeaderboardName(names,'EXAMPLE').ok,false)
  assert.equal(addLeaderboardName(names,'bad/name').ok,false)
  assert.equal(addLeaderboardName(['a','b','c','d','e','f'],'g').ok,false)
  for(const invalid of [[],['one'],['one','ONE'],['one','bad/name'],['a','b','c','d','e','f','g']]) assert.equal(validLeaderboardNames(invalid),false)
  assert.equal(validLeaderboardNames(['a','b']),true)
})

test('competition ranks share ties, keep zero distinct from unavailable and never mutate input',()=>{
  const rows=[row('zero',0),row('zeta',9),row('alpha',9),row('other',2),row('missing',null,'unavailable'),row('pending',null,'pending')]
  assert.deepEqual(rankLeaderboard(rows).map(x=>[x.username,x.rank]),[['alpha',1],['zeta',1],['other',3],['zero',4],['missing',null],['pending',null]])
  assert.equal(rows[0].username,'zero')
})

test('validates counts and requires complete unique public repository coverage for sums',()=>{
  assert.equal(result('followers',profile('a',{followers:0})).value,0)
  assert.equal(result('repositories',profile('a',{publicRepos:-1})).value,null)
  const repos=overview([repo(1,12,3),repo(2,5,4)])
  assert.equal(result('stars',profile(),repos).value,17)
  assert.equal(result('forks',profile(),repos).value,7)
  for(const incomplete of [null,overview([repo(1)]),overview([repo(1),repo(2)],true),overview([repo(1),repo(1)]),overview([repo(1,-1),repo(2)])]) assert.equal(result('stars',profile(),incomplete).value,null)
  assert.equal(result('stars',profile('a',{publicRepos:0}),overview([])).value,0)
})

test('90 complete UTC days exclude today and reject incomplete or duplicate dates',()=>{
  assert.deepEqual(contributionWindow(asOf),{first:'2026-09-30',last:'2026-12-28'})
  const data=calendar(91)
  data.days[90].count=1000
  assert.equal(result('contributions',profile(),null,data).value,90)
  assert.equal(result('contributions',profile(),null,calendar(89)).value,null)
  const duplicate=calendar()
  duplicate.days[89].date=duplicate.days[88].date
  assert.equal(result('contributions',profile(),null,duplicate).value,null)
  assert.equal(result('contributions',profile(),null,null).value,null)
})

test('loads only the selected metric, serializes calls and stops after a 429',async()=>{
  const calls=[], updates=[]
  const fetchers={
    profile:async name=>{calls.push('profile:'+name);if(name==='limited')throw Object.assign(new Error('limit'),{status:429});return profile(name)},
    repositories:async name=>{calls.push('repos:'+name);return overview([repo(1,5),repo(2,1)])},
    contributions:async name=>{calls.push('contributions:'+name);return calendar()},
  }
  await loadLeaderboard(['a','limited','b'],'stars',fetchers,new AbortController().signal,next=>updates.push(next),asOf)
  assert.deepEqual(calls,['profile:a','repos:a','profile:limited'])
  const last=updates.at(-1)
  assert.equal(last.rateLimited,true)
  assert.deepEqual(last.rows.map(r=>[r.status,r.value]),[['ready',6],['unavailable',null],['unavailable',null]])
  assert.equal(updates[0].rows[1].status,'pending')
})

test('isolates errors, rejects renamed identities and fetches profile-only metrics without extra calls',async()=>{
  const updates=[],calls=[]
  await loadLeaderboard(['missing','alias','valid'],'followers',{
    profile:async name=>{calls.push(name);if(name==='missing')throw Object.assign(new Error(),{status:404});return profile(name==='alias'?'different':name)},
    repositories:async()=>{throw new Error('Not expected')},contributions:async()=>{throw new Error('Not expected')},
  },new AbortController().signal,next=>updates.push(next),asOf)
  assert.deepEqual(calls,['missing','alias','valid'])
  const rows=updates.at(-1).rows
  assert.deepEqual(rows.map(r=>r.value),[null,null,5])
  assert.match(rows[1].reason,/different username/)
})

test('cancelled requests cannot publish late rows or contact subsequent users',async()=>{
  const controller=new AbortController(),updates=[],calls=[]
  await loadLeaderboard(['a','b'],'contributions',{
    profile:async name=>{calls.push(name);controller.abort();return profile(name)},
    repositories:async()=>{throw new Error('Not expected')},contributions:async()=>{throw new Error('Not expected')},
  },controller.signal,next=>updates.push(next),asOf)
  assert.deepEqual(calls,['a'])
  assert.equal(updates.length,1)
  assert.equal(updates[0].rows[0].status,'loading')
})

test('exports the selected ranking with missing rows and timing context',()=>{
  const snapshot={...createLeaderboard(['a','b'],'contributions',asOf),rows:[row('a',0),{...row('b',null,'unavailable'),reason:'Missing dates'}]}
  const report=leaderboardReport(snapshot,new Date(asOf))
  assert.deepEqual(report.rows,[[1,'a',0,'Available'],[null,'b',null,'Missing dates']])
  assert.match(createCsv(report),/2026-09-30 to 2026-12-28/)
  assert.match(createCsv(report),/Missing dates/)
  assert.equal(Buffer.from(createPdf(report)).subarray(0,5).toString(),'%PDF-')
})

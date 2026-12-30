import test from 'node:test'
import assert from 'node:assert/strict'
import { filterAlerts, isMonitorView } from '../src/utils/repositoryMonitor.ts'
import { monitorRoute } from '../src/services/repositoryMonitor.ts'
import { monitorAlertsReport } from '../src/utils/analyticsReports.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'
const date = '2026-12-29T00:00:00Z'
const watch = { id:1, username:'example', repositoryId:42, name:'repo', stars:0, forks:2, openItems:null, pushedAt:null, archived:false, checkedAt:date }
const alert = { id:2, watchId:1, username:'example', repositoryName:'repo', message:'Stars 0 → 2 (+2)', observedAt:date, read:false }
test('validates watch and alert data and distinguishes unknown metadata from zero', () => {
  assert.ok(isMonitorView({ watches:[watch], alerts:[alert] }))
  assert.ok(isMonitorView({ watches:[], alerts:[] }))
  assert.ok(isMonitorView({ watches:[{ ...watch, openItems:0 }], alerts:[] }))
  for (const invalid of [
    { watches:[watch,watch], alerts:[] }, { watches:[{ ...watch, name:'..' }], alerts:[] },
    { watches:[{ ...watch, stars:-1 }], alerts:[] }, { watches:[watch], alerts:[{ ...alert, watchId:5 }] },
    { watches:[watch], alerts:[{ ...alert, username:'someone' }] }, { watches:[watch], alerts:[alert,alert] },
  ]) assert.equal(isMonitorView(invalid),false)
})
test('client routes constrain IDs, use correct methods and reject path injection', () => {
  assert.deepEqual(monitorRoute({ kind:'list' }),{ path:'/api/repository-monitor', method:'GET' })
  assert.deepEqual(monitorRoute({ kind:'add', username:'example',repositoryId:42 }),{ path:'/api/repository-monitor/watch/example/42', method:'POST' })
  assert.deepEqual(monitorRoute({ kind:'check', id:1 }),{ path:'/api/repository-monitor/watch/1/check', method:'POST' })
  assert.deepEqual(monitorRoute({ kind:'remove', id:1 }),{ path:'/api/repository-monitor/watch/1', method:'DELETE' })
  assert.deepEqual(monitorRoute({ kind:'readAll' }),{ path:'/api/repository-monitor/alerts/read-all', method:'POST' })
  assert.throws(() => monitorRoute({ kind:'add',username:'../x',repositoryId:1 }))
  assert.throws(() => monitorRoute({ kind:'check',id:-1 }))
})
test('filters unread alerts without mutating the source', () => {
  const rows = [alert,{ ...alert,id:3,read:true }]
  assert.deepEqual(filterAlerts(rows,true).map(x=>x.id),[2])
  assert.deepEqual(filterAlerts(rows,false).map(x=>x.id),[3,2])
  assert.deepEqual(rows.map(x=>x.id),[2,3])
})
test('exports only included alert rows with observation scope caveat', () => {
  const report = monitorAlertsReport([alert], new Date(date))
  assert.equal(report.rows.length,1)
  assert.match(createCsv(report),/Stars/)
  assert.ok(createPdf(report).length>100)
  assert.match(report.notes.join(' '),/No background polling/)
})

test('accepts explicit automation flags and validates automatic routes', () => {
  const automatic = {...watch,automatic:true,lastAutomaticAttemptAt:date}
  assert.ok(isMonitorView({watches:[automatic],alerts:[],automationAvailable:true,emailAvailable:true}))
  assert.equal(isMonitorView({watches:[{...automatic,automatic:'yes'}],alerts:[]}),false)
  assert.equal(isMonitorView({watches:[{...automatic,lastAutomaticAttemptAt:'bad'}],alerts:[]}),false)
  assert.equal(isMonitorView({watches:[],alerts:[],automationAvailable:false,emailAvailable:true}),false)
  assert.deepEqual(monitorRoute({kind:'automatic',id:1,enabled:true}),{path:'/api/repository-monitor/watch/1/automatic/true',method:'POST'})
  assert.deepEqual(monitorRoute({kind:'automatic',id:1,enabled:false}),{path:'/api/repository-monitor/watch/1/automatic/false',method:'POST'})
  assert.throws(()=>monitorRoute({kind:'automatic',id:1,enabled:'true'}))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { isRepositoryReleaseHistory, filterReleases, summarizeReleases, repositoryReleaseReport } from '../src/utils/repositoryReleases.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const row = (tag,publishedAt,prerelease=false,name=null,assetCount=0) => ({tag,publishedAt,prerelease,name,assetCount})
const history = {asOf:'2027-01-02T00:00:00Z',truncated:true,releases:[
  row('v1','2026-12-29T00:00:00Z',false,'First',2),
  row('v2-rc','2027-01-01T01:00:00+02:00',true,'Release candidate',1),
  row('v2','2027-01-01T23:00:00Z',false,'=SUM(1,2)',3),
]}
test('validates bounded releases, unique tags, nullable names and asset counts', () => {
  assert.equal(isRepositoryReleaseHistory(history),true)
  assert.equal(isRepositoryReleaseHistory({...history,releases:[]}),true)
  for (const bad of [null,{}, {...history,asOf:'bad'}, {...history,truncated:1}, {...history,releases:null},
    {...history,releases:Array(31).fill(history.releases[0])}, {...history,releases:[null]}, {...history,releases:[{...history.releases[0],tag:''}]},
    {...history,releases:[{...history.releases[0],name:5}]}, {...history,releases:[{...history.releases[0],name:'a'.repeat(257)}]},
    {...history,releases:[{...history.releases[0],publishedAt:'bad'}]}, {...history,releases:[{...history.releases[0],prerelease:null}]},
    {...history,releases:[{...history.releases[0],assetCount:-1}]}, {...history,releases:[history.releases[0],history.releases[0]]}]) {
    assert.equal(isRepositoryReleaseHistory(bad),false)
  }
})
test('publication ordering, release type and search do not mutate the source', () => {
  assert.deepEqual(filterReleases(history).map(r=>r.tag),['v2','v2-rc','v1'])
  assert.deepEqual(filterReleases(history,'stable').map(r=>r.tag),['v2','v1'])
  assert.deepEqual(filterReleases(history,'prerelease',' CANDIDATE ').map(r=>r.tag),['v2-rc'])
  assert.equal(filterReleases(history,'all','missing').length,0)
  assert.equal(history.releases[0].tag,'v1')
})
test('calculates median publication spacing, UTC month buckets and latest regular release within sample', () => {
  const s = summarizeReleases(history)
  assert.equal(s.count,3)
  assert.equal(s.stable,2)
  assert.equal(s.prereleases,1)
  assert.equal(s.latest.tag,'v2')
  assert.equal(s.latestStable.tag,'v2')
  assert.equal(s.medianDays,(71/24+1)/2)
  assert.deepEqual(s.months,[{month:'2026-12',count:2},{month:'2027-01',count:1}])
  const single = summarizeReleases({...history,releases:[history.releases[1]]})
  assert.equal(single.latestStable,null)
  assert.equal(single.medianDays,null)
  const empty = summarizeReleases({...history,releases:[]})
  assert.equal(empty.latest,null)
  assert.equal(empty.count,0)
  assert.equal(summarizeReleases({...history,releases:history.releases.slice(0,2)}).medianDays,71/24)
})
test('exports whole loaded sample and states limits, with formula neutralization', () => {
  const report=repositoryReleaseReport('owner','repo',history,new Date('2027-01-02T00:00:00Z'))
  assert.equal(report.rows.length,3)
  assert.match(report.notes.join(' '),/Older records exist/)
  assert.match(createCsv(report),/'=SUM/)
  assert.ok(createPdf(report).length>100)
  assert.match(repositoryReleaseReport('owner','repo',{...history,releases:[],truncated:false}).notes.join(' '),/N\/A/)
})

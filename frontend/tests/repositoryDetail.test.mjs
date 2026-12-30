import test from 'node:test'
import assert from 'node:assert/strict'
import { repositoryDetail, repositoryStanding, repositoryDetailReport } from '../src/utils/repositoryDetail.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const now = new Date('2026-12-31T00:00:00Z')
const repo = (id, stars, forks, overrides = {}) => ({
  id, name: 'repo-' + id, description: 'Example', language: 'Java',
  stars, forks, fork: false, archived: false, createdAt:'2026-01-01T00:00:00Z',
  updatedAt:'2026-12-30T00:00:00Z', pushedAt:'2026-12-30T00:00:00Z',
  issuesEnabled: true, openItems: 0, ...overrides,
})

test('calculates competition rank, average and share across complete loaded set without mutation', () => {
  const rows = [repo(1,10,0), repo(2,10,4), repo(3,5,2)]
  Object.freeze(rows)
  assert.deepEqual(repositoryStanding(rows[0], rows, 'stars'), {value:10,rank:1,peers:3,total:25,average:25/3,share:40})
  assert.equal(repositoryStanding(rows[1], rows, 'stars').rank, 1)
  assert.equal(repositoryStanding(rows[2], rows, 'stars').rank, 3)
  assert.equal(repositoryStanding(rows[0], rows, 'forks').share, 0)
})
test('zero totals have no share; unknown counts are excluded without losing valid zeros', () => {
  const rows = [repo(1,0,0), repo(2,0,-1), repo(3,NaN,1.5)]
  assert.deepEqual(repositoryStanding(rows[0], rows, 'stars'), {value:0,rank:1,peers:2,total:0,average:0,share:null})
  assert.equal(repositoryStanding(rows[2], rows, 'stars'), null)
  assert.equal(repositoryStanding(rows[1], rows, 'forks'), null)
  assert.equal(repositoryStanding(repo(4,1,1), rows, 'stars'), null)
  assert.equal(repositoryStanding(repo(1,1,1), rows, 'stars'), null)
})
test('distinguishes unknown metadata from disabled issues and genuine zeros', () => {
  const row = repo(1,1,1,{issuesEnabled:false,openItems:0})
  assert.equal(repositoryDetail(row,[row],now).issuesEnabled,false)
  assert.equal(repositoryDetail(row,[row],now).health.openItems,0)
  const unknown = repo(2,0,0,{issuesEnabled:null,openItems:null,pushedAt:null,archived:true})
  const detail = repositoryDetail(unknown,[unknown],now)
  assert.equal(detail.issuesEnabled,null)
  assert.equal(detail.health.openItems,null)
  assert.equal(detail.health.score,null)
  assert.equal(detail.health.status,'Archived')
})
test('individual report preserves scope, nulls, rank and security of the existing exports', () => {
  const row = repo(1,4,0,{description:'=SUM(1,2)',pushedAt:null})
  const report = repositoryDetailReport('example',row,[row,repo(2,6,0)],true,now)
  const fields = Object.fromEntries(report.rows)
  assert.equal(fields['Stars rank'],2)
  assert.equal(fields['Share of loaded stars (%)'],40)
  assert.equal(fields['Share of loaded forks (%)'],null)
  assert.equal(fields['Last push (UTC)'],null)
  assert.match(report.notes.join(' '),/Truncated set: 2/)
  assert.ok(createCsv(report).includes("'=SUM(1,2)"))
  assert.ok(createPdf(report).length > 100)
  assert.match(repositoryDetailReport('example',row,[row],false).notes.join(' '),/Loaded set: 1/)
})

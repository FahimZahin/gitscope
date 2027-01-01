import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeRepositoryContributors, filterRepositoryContributors, repositoryContributorReport } from '../src/utils/repositoryContributors.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const row=(sha,authorLogin,committedAt)=>({sha:sha.repeat(40),headline:'Change',authorLogin,committedAt})
const history={branch:'main',asOf:'2027-01-02T00:00:00Z',truncated:true,commits:[
  row('a','alice','2026-12-31T01:00:00+02:00'),
  row('b','Alice','2027-01-01T00:00:00Z'),
  row('c','BOB','2026-12-29T00:00:00Z'),
  row('d','bob','2026-12-29T12:00:00Z'),
  row('e','charlie','2026-12-25T00:00:00Z'),
  row('f','delta','2026-12-26T00:00:00Z'),
  row('0',null,'2026-12-26T00:00:00Z'),
  row('1',null,'2026-12-25T00:00:00Z'),
]}

test('groups case-insensitively, ranks ties and uses all loaded commits as share denominator',()=>{
  const s=summarizeRepositoryContributors(history)
  assert.equal(s.total,8)
  assert.equal(s.linked,6)
  assert.equal(s.unlinked,2)
  assert.equal(s.linkedShare,75)
  assert.equal(s.unlinkedShare,25)
  assert.equal(s.topThreeShare,62.5)
  assert.deepEqual(s.ranked.map(x=>[x.login,x.rank,x.commits,x.share]),[
    ['Alice',1,2,25],['bob',1,2,25],['charlie',3,1,12.5],['delta',3,1,12.5]])
  assert.equal(s.ranked[0].activeDays,2)
  assert.equal(s.ranked[0].first,'2026-12-30T23:00:00.000Z')
  assert.equal(s.ranked[0].latest,'2027-01-01T00:00:00.000Z')
  assert.equal(s.ranked[1].activeDays,1)
  assert.equal(history.commits[0].authorLogin,'alice')
})
test('does not treat unlinked commits as a person and distinguishes empty and unknown samples',()=>{
  const empty=summarizeRepositoryContributors({...history,branch:null,truncated:false,commits:[]})
  assert.deepEqual(empty,{total:0,linked:0,unlinked:0,linkedShare:null,unlinkedShare:null,topThreeShare:null,ranked:[]})
  const unknown=summarizeRepositoryContributors({...history,commits:history.commits.slice(-2)})
  assert.equal(unknown.ranked.length,0)
  assert.equal(unknown.linkedShare,0)
  assert.equal(unknown.unlinkedShare,100)
  assert.equal(unknown.topThreeShare,null)
  const one=summarizeRepositoryContributors({...history,commits:[history.commits[0]]})
  assert.equal(one.topThreeShare,100)
  assert.equal(one.unlinkedShare,0)
})
test('keeps sample ranks when sorted or filtered and searches case-insensitive handles',()=>{
  const rows=summarizeRepositoryContributors(history).ranked
  assert.deepEqual(filterRepositoryContributors(rows,' @BOB ').map(x=>[x.login,x.rank]),[['bob',1]])
  assert.deepEqual(filterRepositoryContributors(rows,'','recent').map(x=>x.login),['Alice','bob','delta','charlie'])
  assert.deepEqual(filterRepositoryContributors(rows,'','login').map(x=>x.login),['Alice','bob','charlie','delta'])
  assert.equal(filterRepositoryContributors(rows,'missing').length,0)
  assert.equal(rows[2].login,'charlie')
})
test('exports all ranked accounts and an explicitly unranked unlinked aggregate, with context',()=>{
  const report=repositoryContributorReport('owner','repo',history,new Date('2027-01-02T00:00:00Z'))
  assert.equal(report.rows.length,5)
  assert.deepEqual(report.rows.at(-1),[null,'Unlinked commits (not a person)',2,25,null,null,null])
  assert.match(report.notes.join(' '),/older history exists/)
  assert.match(createCsv(report),/Unlinked commits/)
  assert.ok(createPdf(report).length>100)
  const empty=repositoryContributorReport('owner','repo',{...history,branch:null,truncated:false,commits:[]})
  assert.equal(empty.rows.length,0)
  assert.match(empty.notes.join(' '),/Default branch: None/)
  const single=repositoryContributorReport('owner','repo',{...history,commits:[history.commits[0]]})
  assert.equal(single.rows.length,1)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { isRepositoryName, isRepositoryCommitHistory, commitTimeline, repositoryCommitReport } from '../src/utils/repositoryCommits.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const row = (char, committedAt, headline = 'Update', authorLogin = 'developer') => ({sha:char.repeat(40), committedAt,headline,authorLogin})
const history = {branch:'main', asOf:'2027-01-01T00:00:00Z', truncated:true, commits:[
  row('a','2026-12-30T22:00:00Z'),row('b','2026-12-31T01:00:00+02:00','Fix API',null),row('c','2026-12-31T23:00:00Z','=SUM(1,2)'),
]}
test('validates repository route names', () => {
  for (const name of ['a','a_b.C-2','a'.repeat(100)]) assert.equal(isRepositoryName(name),true)
  for (const name of ['','.', '..','a/b','a%20b','a'.repeat(101)]) assert.equal(isRepositoryName(name),false)
})
test('validates bounded history, including empty repository and unlinked authors', () => {
  assert.equal(isRepositoryCommitHistory(history),true)
  assert.equal(isRepositoryCommitHistory({...history,branch:null,commits:[],truncated:false}),true)
  for (const bad of [null,{}, {...history,asOf:'invalid'}, {...history,truncated:1}, {...history,branch:''},
    {...history,branch:null}, {...history,branch:null,commits:[]}, {...history,commits:null},
    {...history,commits:Array(51).fill(history.commits[0])},
    {...history,commits:[null]}, {...history,commits:[{...history.commits[0],sha:'abc'}]},
    {...history,commits:[{...history.commits[0],headline:'a'.repeat(257)}]},
    {...history,commits:[{...history.commits[0],committedAt:'bad'}]},
    {...history,commits:[{...history.commits[0],authorLogin:42}]},
    {...history,commits:[history.commits[0],history.commits[0]]}]) assert.equal(isRepositoryCommitHistory(bad),false)
})
test('groups observed UTC dates without inventing zeros, filters case-insensitively and preserves original data', () => {
  assert.deepEqual(commitTimeline(history).map(group => [group.day,group.entries.map(c=>c.sha[0])]),[['2026-12-31',['c']],['2026-12-30',['b','a']]])
  assert.equal(commitTimeline(history,' fix API ')[0].entries[0].sha[0],'b')
  assert.equal(commitTimeline(history,'developer').flatMap(x=>x.entries).length,2)
  assert.equal(commitTimeline(history,'missing').length,0)
  assert.equal(history.commits[0].sha[0],'a')
})
test('commit report exports entire bounded sample with methodology and neutralizes spreadsheet formulas', () => {
  const report = repositoryCommitReport('owner','repo',history,new Date('2027-01-01T00:00:00Z'))
  assert.equal(report.rows.length,3)
  assert.match(report.notes.join(' '),/older history exists/)
  assert.match(createCsv(report),/'=SUM/)
  assert.ok(createPdf(report).length>100)
  assert.match(repositoryCommitReport('owner','repo',{...history,branch:null,truncated:false,commits:[]}).notes.join(' '),/None/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { isRepositoryWorkHistory, filterWork, summarizeWork, repositoryWorkReport } from '../src/utils/repositoryWork.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'

const item=(number,kind,state,createdAt,finishedAt,title='Work',draft=false)=>({number,kind,state,createdAt,finishedAt,title,draft})
const day=n=>'2026-12-'+String(n).padStart(2,'0')+'T00:00:00Z'
const history={asOf:day(31),counts:{openIssues:5,closedIssues:9,openPulls:2,closedPulls:1,mergedPulls:3},issuesTruncated:true,pullsTruncated:false,items:[
  item(1,'ISSUE','CLOSED',day(20),day(22),'=SUM(1,2)'),
  item(2,'PULL','MERGED',day(22),day(26),'Merged change'),
  item(3,'PULL','OPEN',day(24),null,'Draft change',true),
  item(4,'ISSUE','CLOSED',day(25),day(31),'Fixed issue'),
  item(5,'PULL','MERGED',day(26),null,'Missing date'),
]}
test('validates state, kind, dates, counts, drafts and unique numbers',()=>{
  assert.equal(isRepositoryWorkHistory(history),true)
  const first=history.items[0]
  for(const bad of [null,{}, {...history,asOf:'bad'}, {...history,issuesTruncated:null}, {...history,pullsTruncated:1}, {...history,counts:null},
    {...history,counts:{...history.counts,mergedPulls:-1}}, {...history,items:null},
    {...history,items:Array(41).fill(first)}, {...history,items:Array.from({length:21},(_,i)=>({...first,number:i+1}))},
    {...history,items:Array.from({length:21},(_,i)=>({...history.items[1],number:i+1}))},
    ...[null,{...first,number:0},{...first,kind:'OTHER'},{...first,title:1},{...first,title:'a'.repeat(257)},{...first,state:'MERGED'},{...first,draft:1},{...first,draft:true},{...first,createdAt:'bad'},{...first,finishedAt:'bad'},{...first,finishedAt:day(19)},{...first,state:'OPEN'}].map(row=>({...history,items:[row]})),
    {...history,items:[first,first]}]) assert.equal(isRepositoryWorkHistory(bad),false)
})
test('filters by kind, state, title or item number without mutation',()=>{
  assert.deepEqual(filterWork(history).map(x=>x.number),[5,4,3,2,1])
  assert.deepEqual(filterWork(history,'ISSUE','CLOSED').map(x=>x.number),[4,1])
  assert.deepEqual(filterWork(history,'PULL','MERGED',' CHANGE ').map(x=>x.number),[2])
  assert.deepEqual(filterWork(history,'all','all','#3').map(x=>x.number),[3])
  assert.equal(filterWork(history,'all','all','not present').length,0)
  assert.equal(history.items[0].number,1)
})
test('uses full counts for merge share and only timed sample items for durations',()=>{
  const s=summarizeWork(history)
  assert.equal(s.mergeShare,75)
  assert.deepEqual(s.issueDuration,{count:2,days:4})
  assert.deepEqual(s.mergeDuration,{count:1,days:4})
  assert.equal(s.loadedIssues,2)
  assert.equal(s.loadedPulls,3)
  const empty=summarizeWork({...history,counts:{...history.counts,closedPulls:0,mergedPulls:0},items:[]})
  assert.equal(empty.mergeShare,null)
  assert.equal(empty.issueDuration.days,null)
  assert.equal(empty.mergeDuration.days,null)
})
test('exports count context and all loaded items with safe spreadsheet fields',()=>{
  const report=repositoryWorkReport('owner','repo',history,new Date(day(31)))
  assert.equal(report.rows.length,5)
  assert.match(report.notes.join(' '),/closed unmerged PRs 1/)
  assert.match(createCsv(report),/'=SUM/)
  assert.ok(createPdf(report).length>100)
  assert.match(repositoryWorkReport('owner','repo',{...history,items:[]}).notes.join(' '),/N\/A/)
})

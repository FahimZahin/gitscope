import test from 'node:test'
import assert from 'node:assert/strict'
import {isRepositoryLanguageComposition,summarizeRepositoryLanguages,filterRepositoryLanguages,repositoryLanguageReport} from '../src/utils/repositoryLanguages.ts'
import {createCsv,createPdf} from '../src/utils/reportExport.ts'

const sample={asOf:'2027-01-02T00:00:00Z',totalCount:3,totalBytes:1000,truncated:false,languages:[
  {name:'CSS',bytes:100},{name:'Java',bytes:700},{name:'HTML',bytes:200}]}
const empty={...sample,totalCount:0,totalBytes:0,languages:[]}
const bounded={...sample,totalCount:102,totalBytes:1250,truncated:true,languages:Array.from({length:100},(_,i)=>({name:'Language '+i,bytes:10}))}

test('validates complete, empty and bounded language composition',()=>{
  for(const item of [sample,empty,bounded]) assert.equal(isRepositoryLanguageComposition(item),true)
  for(const item of [null,'bogus',{...sample,asOf:'bad'},{...sample,totalCount:1},{...sample,totalBytes:1},
    {...sample,truncated:true},{...sample,languages:[null]}, {...sample,languages:[{name:' ',bytes:1}]},
    {...sample,languages:[{name:'Java',bytes:-1}]},
    {...sample,languages:[{name:'Java',bytes:500},{name:'java',bytes:500}]},
    {...bounded,totalBytes:1001},{...bounded,totalCount:100},{...sample,totalBytes:2147483648},
    {...sample,totalCount:1,languages:[{name:'Empty',bytes:0}]},
    {...bounded,languages:[...bounded.languages,{name:'extra',bytes:1}]}]) assert.equal(isRepositoryLanguageComposition(item),false)
})

test('computes shares of all classified bytes and does not mutate the source',()=>{
  const s=summarizeRepositoryLanguages(sample)
  assert.deepEqual(s.rows.map(row=>[row.name,row.share]),[['Java',70],['HTML',20],['CSS',10]])
  assert.equal(s.dominant.name,'Java')
  assert.equal(s.coverage,100)
  assert.equal(s.omittedCount,0)
  assert.equal(s.omittedBytes,0)
  assert.equal(sample.languages[0].name,'CSS')
  const z=summarizeRepositoryLanguages(empty)
  assert.equal(z.coverage,null)
  assert.equal(z.dominant,null)
  assert.equal(z.omittedShare,null)
})

test('preserves omitted bytes and unfiltered denominators in truncated and searched results',()=>{
  const s=summarizeRepositoryLanguages(bounded)
  assert.equal(s.coverage,80)
  assert.equal(s.omittedBytes,250)
  assert.equal(s.omittedCount,2)
  assert.equal(s.omittedShare,20)
  assert.equal(filterRepositoryLanguages(sample,' JAVA ')[0].share,70)
  assert.deepEqual(filterRepositoryLanguages(sample,'','name').map(row=>row.name),['CSS','HTML','Java'])
  assert.deepEqual(filterRepositoryLanguages(sample,'absent'),[])
})

test('exports complete loaded rows with separate unlisted aggregate and limitations',()=>{
  const report=repositoryLanguageReport('owner','repo',bounded,new Date('2027-01-02T00:00:00Z'))
  assert.equal(report.rows.length,101)
  assert.deepEqual(report.rows.at(-1),['Unlisted languages (2)',250,20])
  assert.match(createCsv(report),/Unlisted languages/)
  assert.match(report.notes.join(' '),/not repository disk size/)
  assert.ok(createPdf(report).length>100)
  assert.equal(repositoryLanguageReport('owner','repo',empty).rows.length,0)
  assert.equal(repositoryLanguageReport('owner','repo',sample).rows.length,3)
})

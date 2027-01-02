import test from 'node:test'
import assert from 'node:assert/strict'
import {isRepositoryProjectMetadata,licenseStatus,filterTopics,repositoryMetadataReport} from '../src/utils/repositoryMetadata.ts'
import {createCsv,createPdf} from '../src/utils/reportExport.ts'

const sample={asOf:'2027-01-02T00:00:00Z',license:{name:'MIT License',spdxId:'MIT',pseudoLicense:false},
  defaultBranch:'main',homepage:'https://example.org',empty:false,template:true,issuesEnabled:true,
  pullRequestsEnabled:true,wikiEnabled:false,discussionsEnabled:false,topicCount:2,topicsTruncated:false,topics:['spring','java']}
const empty={...sample,license:null,defaultBranch:null,homepage:null,topicCount:0,topics:[]}
const bounded={...sample,topicCount:21,topicsTruncated:true,topics:Array.from({length:20},(_,i)=>'topic-'+i)}

test('validates reported metadata, optional fields, and bounded topics',()=>{
  for(const item of [sample,empty,bounded,{...sample,homepage:'javascript:alert(1)'}]) assert.equal(isRepositoryProjectMetadata(item),true)
  for(const item of [null,'invalid',{...sample,asOf:'bad'},{...sample,license:{}},{...sample,license:{...sample.license,pseudoLicense:null}},
    {...sample,license:{...sample.license,spdxId:12}},{...sample,homepage:9},{...sample,defaultBranch:' '},
    {...sample,defaultBranch:'bad\nbranch'},{...sample,wikiEnabled:null},{...sample,topicCount:-1},
    {...sample,topics:['Java','java']},{...sample,topics:[12,'java']},{...sample,topics:['java']},
    {...sample,topicsTruncated:true},{...bounded,topicCount:20},{...bounded,topics:[...bounded.topics,'extra']}])
    assert.equal(isRepositoryProjectMetadata(item),false)
})

test('distinguishes absent, placeholder, unknown and identified license metadata',()=>{
  assert.equal(licenseStatus(sample),'identified')
  assert.equal(licenseStatus(empty),'not-reported')
  for(const license of [{...sample.license,pseudoLicense:true},{...sample.license,spdxId:null},
    {...sample.license,spdxId:'NOASSERTION'},{...sample.license,spdxId:'NONE'}])
    assert.equal(licenseStatus({...sample,license}),'unclassified')
})
test('filters topics case-insensitively without mutating the original array',()=>{
  assert.deepEqual(filterTopics(sample),['java','spring'])
  assert.deepEqual(filterTopics(sample,' SPR '),['spring'])
  assert.deepEqual(filterTopics(sample,'none'),[])
  assert.deepEqual(sample.topics,['spring','java'])
})
test('exports complete metadata and topics with caveats rather than inferred legal permissions',()=>{
  const report=repositoryMetadataReport('owner','repo',sample,new Date('2027-01-02T00:00:00Z'))
  assert.ok(report.rows.some(row=>row[0]==='SPDX identifier'&&row[1]==='MIT'))
  assert.ok(report.rows.some(row=>row[0]==='Wiki enabled'&&row[1]==='No'))
  assert.match(report.notes.join(' '),/not a legal conclusion/)
  assert.match(createCsv(report),/java/)
  assert.ok(createPdf(report).length>100)
  assert.ok(repositoryMetadataReport('owner','repo',empty).rows.some(row=>row[1]==='No license reported'))
  assert.match(repositoryMetadataReport('owner','repo',bounded).notes.join(' '),/20 loaded of 21/)
  assert.ok(repositoryMetadataReport('owner','repo',{...sample,license:{...sample.license,pseudoLicense:true}}).rows.some(row=>row[1]==='Unclassified license metadata'))
})

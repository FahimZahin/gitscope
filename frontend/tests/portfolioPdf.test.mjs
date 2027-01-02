import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPortfolio, defaultPortfolioOptions } from '../src/utils/portfolio.ts'
import { createPortfolioPdf } from '../src/utils/portfolioPdf.ts'

const profile = { username:'example', name:'Example Developer', bio:'', publicRepos:7, followers:0 }
const repo = (id, overrides={}) => ({ id,name:'project-'+id,description:'A developer tool.',language:'TypeScript',stars:0,forks:0,archived:false,fork:false,updatedAt:'2027-01-01T00:00:00Z',...overrides })
const now = new Date('2027-01-02T08:45:41Z')
const build = (repositories, options={}, overrides={}) => {
  const overview = { repositories,truncated:false }
  const user = {...profile,...overrides}
  return buildPortfolio(user,overview,{...defaultPortfolioOptions(user,overview),...options})
}
const pdf = portfolio => Buffer.from(createPortfolioPdf(portfolio,now)).toString('ascii')
const pageCount = content => Number(content.match(/\/Type \/Pages \/Count (\d+)/)[1])
const destinations = content => [...content.matchAll(/\/S \/URI \/URI \(([^)]+)\)/g)].map(m=>m[1])

test('export a single portrait page for six typical projects, with vector graphics and real GitHub links',()=>{
  const content = pdf(build(Array.from({length:6},(_,i)=>repo(i+1,{language:['Java','TypeScript','HTML','Kotlin'][i%4]})),{selectedIds:[1,2,3,4,5,6]}))
  assert.ok(content.startsWith('%PDF-1.4'))
  assert.equal(pageCount(content),1)
  assert.match(content,/\/MediaBox \[0 0 595 842\]/)
  assert.match(content,/\/BaseFont \/Helvetica-Bold/)
  assert.match(content,/Language distribution/)
  assert.match(content,/Selected projects/)
  assert.match(content,/Snapshot 2027-01-02 UTC/)
  assert.deepEqual(destinations(content),['https://github.com/example',...Array.from({length:6},(_,i)=>'https://github.com/example/project-'+(i+1))])
})

test('generate byte-accurate cross references and stream lengths; escape PDF delimiters and Latin-1 text',()=>{
  const content = pdf(build([repo(1,{description:'Café (Java) \\ 😀 — secure'})],{title:'Test (name)'}))
  assert.ok(content.includes('Caf\\351 \\(Java\\) \\\\ ? - secure'))
  const offset = Number(content.match(/startxref\n(\d+)/)[1])
  assert.equal(content.slice(offset,offset+4),'xref')
  const offsets = [...content.slice(offset).matchAll(/^(\d{10}) 00000 n $/gm)]
  offsets.forEach((match,index)=>assert.ok(content.slice(Number(match[1])).startsWith((index+1)+' 0 obj\n')))
  for(const match of content.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g)) assert.equal(match[2].length,Number(match[1]))
})

test('respect hidden stats, unknown languages, archive and fork labels, order, and three theme choices',()=>{
  const items = [repo(1,{language:null,fork:true,archived:true}),repo(2,{language:'Java'})]
  const variants = ['indigo','graphite','teal'].map(theme=>pdf(build(items,{theme,includeStats:false,selectedIds:[2,1]})))
  assert.equal(new Set(variants).size,3)
  for(const content of variants){
    assert.doesNotMatch(content,/\(Public repositories\)|\(Followers\)/)
    assert.match(content,/Not reported/)
    assert.match(content,/Language not reported/)
    assert.match(content,/Fork .* Archived/)
    assert.deepEqual(destinations(content),['https://github.com/example','https://github.com/example/project-2','https://github.com/example/project-1'])
  }
})

test('handle empty portfolios and unavailable counts',()=>{
  const content = pdf(build([],{}, {followers:-1, publicRepos:-1}))
  assert.equal(pageCount(content),1)
  assert.match(content,/No projects selected/)
  assert.match(content,/\(N\/A\)/)
  assert.doesNotMatch(content,/Language distribution/)
})

test('paginate maximum-length content without losing any selected repository or letting user text create links',()=>{
  const items = Array.from({length:8},(_,i)=>repo(i+1,{name:'W'.repeat(98)+i,description:'W'.repeat(400),language:'W'.repeat(59)+i,stars:Number.MAX_SAFE_INTEGER}))
  const portfolio = build(items,{title:'W'.repeat(100),introduction:'W'.repeat(570)+' https://evil.invalid',selectedIds:[1,2,3,4,5,6,7,8]})
  const content = pdf(portfolio)
  assert.ok(pageCount(content)>1)
  assert.ok(content.includes('Selected projects \\(continued\\)'))
  assert.deepEqual(destinations(content),[portfolio.profileUrl,...portfolio.projects.map(p=>p.url)])
  assert.ok(!destinations(content).some(link=>link.includes('evil.invalid')))
})

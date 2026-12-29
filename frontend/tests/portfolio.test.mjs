import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPortfolio, createPortfolioHtml, createPortfolioMarkdown, defaultPortfolioOptions, portfolioCandidates, portfolioCoverage, portfolioFilename, portfolioReport, togglePortfolioProject, MAX_PORTFOLIO_PROJECTS } from '../src/utils/portfolio.ts'
import { createPdf } from '../src/utils/reportExport.ts'

const profile = { username:'example', name:'Example Developer', bio:'Public bio', publicRepos:22, followers:0, profileUrl:'https://example.invalid' }
const repo = (id, overrides = {}) => ({ id, name:'project-'+id, description:'Description', language:'Java', stars:id, forks:0, fork:false, archived:false, updatedAt:'2026-01-01T00:00:00Z', ...overrides })
const overview = (repositories, truncated = false) => ({ repositories,truncated })
const build = (data, options = {}) => buildPortfolio(profile,data,{...defaultPortfolioOptions(profile,data),...options})

test('rank defaults by original, non-archived projects, then stars without mutating input', () => {
  const data = overview([repo(1),repo(2,{fork:true,stars:100}),repo(3,{archived:true,stars:200}),repo(4)])
  assert.deepEqual(defaultPortfolioOptions(profile,data).selectedIds,[4,1])
  assert.deepEqual(data.repositories.map(x=>x.id),[1,2,3,4])
  assert.deepEqual(portfolioCandidates(data.repositories).map(x=>x.id),[4,1,2,3])
})

test('deduplicate and validate candidates and limit selected projects', () => {
  const data = overview([...Array.from({length:12},(_,i)=>repo(i+1)),repo(1),repo(99,{name:'javascript:alert(1)'}),repo(98,{name:'..'}),repo(97,{stars:-1})])
  const selected = [99,98,97,1,1,2,3,4,5,6,7,8,9]
  assert.equal(portfolioCandidates(data.repositories).length,12)
  assert.equal(defaultPortfolioOptions(profile,data).selectedIds.length,6)
  assert.deepEqual(build(data,{selectedIds:selected}).projects.map(x=>x.name),Array.from({length:MAX_PORTFOLIO_PROJECTS},(_,i)=>'project-'+(i+1)))
  const ids = [1,2,3,4,5,6,7,8]
  assert.equal(togglePortfolioProject(ids,9,data.repositories),ids)
  assert.deepEqual(togglePortfolioProject(ids,2,data.repositories),[1,3,4,5,6,7,8])
  assert.deepEqual(togglePortfolioProject([],123,data.repositories),[])
})

test('preserve selection order, label forks and archives, and scope language counts to selected projects', () => {
  const data = overview([repo(1),repo(2,{language:'TypeScript',fork:true,archived:true}),repo(3),repo(4,{language:null})],true)
  const result = build(data,{selectedIds:[2,4,3],includeStats:false})
  assert.deepEqual(result.projects.map(x=>x.name),['project-2','project-4','project-3'])
  assert.deepEqual(result.languages,[{name:'Java',count:1},{name:'TypeScript',count:1}])
  assert.equal(result.stats,null)
  assert.match(portfolioCoverage(result),/3 selected projects from 4 loaded public repositories \(capped sample\)/)
  assert.match(createPortfolioHtml(result),/Fork · Archived/)
  assert.doesNotMatch(createPortfolioHtml(result),/<small>Followers/)
})

test('handle empty profiles, invalid theme and unknown counts without inventing values', () => {
  const data = overview([])
  const empty = buildPortfolio({...profile,name:'',bio:null,followers:-1},data,{title:'  ', introduction:'', theme:'constructor', includeStats:true, selectedIds:[]})
  assert.equal(empty.title,'example')
  assert.equal(empty.theme,'indigo')
  assert.equal(empty.stats.followers,null)
  assert.match(createPortfolioHtml(empty),/No projects selected/)
  assert.match(createPortfolioMarkdown(empty),/Followers: Unavailable/)
  assert.throws(()=>buildPortfolio({...profile,username:'bad/user'},data,defaultPortfolioOptions(profile,data)),/Invalid GitHub username/)
})

test('escape hostile public and editable metadata in HTML and Markdown', () => {
  const data = overview([repo(1,{description:'<script>alert(1)</script> [click](https://evil.invalid)\n# Header',language:'<img src=x>'})])
  const result = build(data,{title:'<script>alert(1)</script>',introduction:'[click](javascript:alert(1)) https://evil.invalid',theme:'graphite'})
  const html = createPortfolioHtml(result)
  assert.match(html,/Content-Security-Policy/)
  assert.match(html,/&lt;script&gt;/)
  assert.doesNotMatch(html,/<script|<img|<iframe|<link|<form/i)
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),['https://github.com/example','https://github.com/example/project-1'])
  const markdown = createPortfolioMarkdown(result)
  assert.doesNotMatch(markdown,/<script|<img|\]\(https:\/\/evil|\]\(javascript:|\n# Header/)
  assert.match(markdown,/https&#58;\/\/evil/)
  assert.equal(portfolioFilename(result,'html'),'gitscope-example-portfolio.html')
})

test('produce PDF summaries at maximum field lengths and project counts', () => {
  const data = overview(Array.from({length:8},(_,i)=>repo(i+1,{description:'x'.repeat(400),language:'y'.repeat(60)})))
  const result = build(data,{title:'z'.repeat(100),introduction:'a'.repeat(600),selectedIds:[1,2,3,4,5,6,7,8]})
  const report = portfolioReport(result,new Date('2026-12-29T12:00:00Z'))
  assert.equal(report.rows.filter(row=>row[0]==='Project').length,8)
  const pdf = createPdf(report)
  assert.equal(Buffer.from(pdf).subarray(0,5).toString(),'%PDF-')
  assert.ok(pdf.length>100)
})

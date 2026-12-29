import type { DeveloperProfile, DeveloperRepository, RepositoryOverview } from '../types/github'
import type { AnalyticsReport, ReportValue } from './reportExport.ts'
import { isValidUsername } from './githubUsername.ts'

export const MAX_PORTFOLIO_PROJECTS = 8
export const portfolioThemes = {
  indigo: { label: 'Indigo', background: '#f4f6fb', surface: '#ffffff', text: '#172038', muted: '#475569', border: '#dce3ef', accent: '#4338ca', accentSoft: '#eef2ff' },
  graphite: { label: 'Graphite', background: '#101418', surface: '#1b232b', text: '#f1f5f9', muted: '#cbd5e1', border: '#394551', accent: '#93c5fd', accentSoft: '#26364c' },
  teal: { label: 'Teal', background: '#eff8f6', surface: '#ffffff', text: '#153a37', muted: '#385b57', border: '#d3e6e1', accent: '#0f766e', accentSoft: '#e3f5ee' },
} as const
export type PortfolioTheme = keyof typeof portfolioThemes
export interface PortfolioOptions {
  title: string
  introduction: string
  theme: PortfolioTheme
  includeStats: boolean
  selectedIds: number[]
}

const clean = (value: string | null | undefined, limit: number) =>
  // eslint-disable-next-line no-control-regex -- remove control characters from exported text
  Array.from((typeof value === 'string' ? value : '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim()).slice(0, limit).join('')
const validRepository = (repo: DeveloperRepository) => Number.isSafeInteger(repo.id) && repo.id > 0 &&
  typeof repo.name === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(repo.name) && repo.name !== '.' && repo.name !== '..'
  && Number.isSafeInteger(repo.stars) && repo.stars >= 0 && Number.isSafeInteger(repo.forks) && repo.forks >= 0

const updatedTime = (value: string) => {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function portfolioCandidates(repositories: DeveloperRepository[]) {
  const seen = new Set<number>()
  return repositories.filter(repo => {
    if (!validRepository(repo) || seen.has(repo.id)) return false
    seen.add(repo.id)
    return true
  }).sort((a,b) => Number(a.archived) - Number(b.archived) || Number(a.fork) - Number(b.fork) ||
    b.stars - a.stars || (updatedTime(b.updatedAt) - updatedTime(a.updatedAt)) || a.name.localeCompare(b.name) || a.id - b.id)
}
export function defaultPortfolioOptions(profile: DeveloperProfile, overview: RepositoryOverview): PortfolioOptions {
  return {
    title: clean(profile.name, 100) || profile.username,
    introduction: clean(profile.bio, 600),
    theme: 'indigo', includeStats: true,
    selectedIds: portfolioCandidates(overview.repositories).filter(repo => !repo.fork && !repo.archived).slice(0, 6).map(repo => repo.id),
  }
}
export function togglePortfolioProject(ids: number[], id: number, candidates: DeveloperRepository[]) {
  if (ids.includes(id)) return ids.filter(value => value !== id)
  if (ids.length >= MAX_PORTFOLIO_PROJECTS || !candidates.some(repo => repo.id === id)) return ids
  return [...ids,id]
}

export function buildPortfolio(profile: DeveloperProfile, overview: RepositoryOverview, options: PortfolioOptions) {
  if (!isValidUsername(profile.username)) throw new Error('Invalid GitHub username.')
  const byId = new Map(portfolioCandidates(overview.repositories).map(repo => [repo.id,repo]))
  const projects = [...new Set(options.selectedIds)].filter(id => byId.has(id)).slice(0,MAX_PORTFOLIO_PROJECTS).map(id => {
    const repo = byId.get(id)!
    return { name: repo.name, description: clean(repo.description, 400), language: clean(repo.language, 60) || null,
      stars: repo.stars, forks: repo.forks, fork: repo.fork, archived: repo.archived,
      url: 'https://github.com/' + encodeURIComponent(profile.username) + '/' + encodeURIComponent(repo.name) }
  })
  const languageCounts = new Map<string,number>()
  for (const project of projects) if (project.language) languageCounts.set(project.language,(languageCounts.get(project.language) ?? 0)+1)
  const languages = [...languageCounts.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]))
    .map(([name,count])=>({ name,count }))
  const safeCount = (value: number) => Number.isSafeInteger(value) && value >= 0 ? value : null
  return {
    username: profile.username, title: clean(options.title,100) || clean(profile.name,100) || profile.username,
    introduction: clean(options.introduction,600), theme: Object.hasOwn(portfolioThemes,options.theme) ? options.theme : 'indigo' as const,
    profileUrl: 'https://github.com/' + encodeURIComponent(profile.username),
    stats: options.includeStats ? { publicRepos: safeCount(profile.publicRepos), followers: safeCount(profile.followers) } : null,
    projects, languages, loaded: overview.repositories.length, truncated: overview.truncated,
  }
}
export type Portfolio = ReturnType<typeof buildPortfolio>
const escapeHtml = (value: string) => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
const h = escapeHtml
const formatCount = (value: number | null) => value === null ? 'Unavailable' : value.toLocaleString('en-US')
export const projectType = (project: Portfolio['projects'][number]) => [project.fork ? 'Fork' : 'Original', ...(project.archived ? ['Archived'] : [])].join(' · ')
export const portfolioCoverage = (portfolio: Portfolio) => portfolio.projects.length + ' selected project' + (portfolio.projects.length === 1 ? '' : 's') +
  ' from ' + portfolio.loaded + ' loaded public repositories' + (portfolio.truncated ? ' (capped sample)' : '') + '.'
export const portfolioFilename = (portfolio: Portfolio, extension: 'html' | 'md') => 'gitscope-' + portfolio.username.toLowerCase() + '-portfolio.' + extension

/** Self-contained, no scripts, remote assets, embeds or arbitrary link destinations. */
export function createPortfolioHtml(portfolio: Portfolio): string {
  const theme = portfolioThemes[portfolio.theme]
  const projects = portfolio.projects.map(project => `<article class="project"><div class="project-top"><h3><a href="${h(project.url)}" rel="noreferrer">${h(project.name)}</a></h3><span class="tag">${h(projectType(project))}</span></div><p>${h(project.description || 'No public description provided.')}</p><footer><span>${h(project.language ?? 'Language not reported')}</span><span>${project.stars} stars · ${project.forks} forks</span></footer></article>`).join('')
  const languages = portfolio.languages.map(language => `<span class="tag">${h(language.name)} · ${language.count}</span>`).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'">
<title>${h(portfolio.title)} — Developer portfolio</title>
<style>
*{box-sizing:border-box}html{color-scheme:${portfolio.theme === 'graphite' ? 'dark' : 'light'}}body{margin:0;background:${theme.background};color:${theme.text};font:16px/1.6 system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:56px 24px}header{border-bottom:1px solid ${theme.border};padding-bottom:28px}h1{font-size:clamp(32px,6vw,54px);line-height:1.1;margin:12px 0;letter-spacing:-.035em;overflow-wrap:anywhere}h2{font-size:22px;margin:30px 0 12px}h3{font-size:18px;margin:0;overflow-wrap:anywhere}p{color:${theme.muted};overflow-wrap:anywhere}a{color:${theme.accent};text-underline-offset:3px;overflow-wrap:anywhere}.intro{max-width:680px;white-space:pre-wrap}.label{font-size:12px;letter-spacing:.10em;text-transform:uppercase;color:${theme.accent};font-weight:700}.stats,.tags{display:flex;gap:12px;flex-wrap:wrap}.stat{border:1px solid ${theme.border};background:${theme.surface};border-radius:14px;padding:12px 18px}.stat strong{display:block;font-size:24px}.stat small{color:${theme.muted}}.tag{display:inline-block;background:${theme.accentSoft};color:${theme.accent};border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600;overflow-wrap:anywhere}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.project{background:${theme.surface};border:1px solid ${theme.border};border-radius:16px;padding:20px;break-inside:avoid}.project-top{display:flex;align-items:start;justify-content:space-between;gap:10px;flex-wrap:wrap}.project footer{border-top:1px solid ${theme.border};padding-top:12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:${theme.muted};font-size:13px}.source{margin-top:32px;font-size:12px;color:${theme.muted}}@media(max-width:620px){main{padding:28px 16px}.grid{grid-template-columns:1fr}}@media print{body{background:#fff!important;color:#111!important}main{padding:0;max-width:none}p,.project footer,.source,.stat small{color:#333!important}.project,.stat{background:#fff!important;border:1px solid #ccc!important}.tag{background:#eee!important;color:#111!important}a,.label{color:#111!important}header{break-after:avoid}.grid{display:block}.project{margin-bottom:12px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><main>
<header><div class="label">Developer portfolio</div><h1>${h(portfolio.title)}</h1><a href="${h(portfolio.profileUrl)}" rel="noreferrer">@${h(portfolio.username)} on GitHub</a>${portfolio.introduction ? `<p class="intro">${h(portfolio.introduction)}</p>` : ''}
${portfolio.stats ? `<div class="stats"><div class="stat"><strong>${formatCount(portfolio.stats.publicRepos)}</strong><small>Public repositories</small></div><div class="stat"><strong>${formatCount(portfolio.stats.followers)}</strong><small>Followers</small></div></div>` : ''}</header>
<section><h2>Selected projects</h2><p>${h(portfolioCoverage(portfolio))}</p>${projects ? `<div class="grid">${projects}</div>` : '<p>No projects selected.</p>'}</section>
${languages ? `<section><h2>Primary languages in selected projects</h2><div class="tags">${languages}</div></section>` : ''}
<footer class="source">Generated with GitScope from loaded public GitHub metadata and optional edited introduction. Language labels describe repositories, not individual proficiency. Counts are a snapshot, not a live feed.</footer>
</main></body></html>`
}

// Escape inline Markdown markup and HTML, including newline/control injection.
// The only destinations are fixed HTTPS GitHub links produced by buildPortfolio.
const md = (value: string) => h(value.replace(/[\\`*_{}[\]()#+.!|~]/g,'\\$&')).replace(/:/g,'&#58;').replace(/@/g,'&#64;')
export function createPortfolioMarkdown(portfolio: Portfolio): string {
  const lines = ['# '+md(portfolio.title), '', 'GitHub: [@'+md(portfolio.username)+']('+portfolio.profileUrl+')', '']
  if (portfolio.introduction) lines.push(md(portfolio.introduction),'')
  if (portfolio.stats) lines.push('- Public repositories: '+formatCount(portfolio.stats.publicRepos),'- Followers: '+formatCount(portfolio.stats.followers),'')
  lines.push('## Selected projects','',md(portfolioCoverage(portfolio)),'')
  for (const project of portfolio.projects) lines.push('### ['+md(project.name)+']('+project.url+')','',
    md(projectType(project))+' · '+md(project.language ?? 'Language not reported')+' · '+project.stars+' stars · '+project.forks+' forks','',
    md(project.description || 'No public description provided.'),'')
  if (!portfolio.projects.length) lines.push('No projects selected.','')
  if (portfolio.languages.length) {
    lines.push('## Primary languages in selected projects','')
    for (const language of portfolio.languages) lines.push('- '+md(language.name)+': '+language.count+' selected project(s)')
    lines.push('')
  }
  lines.push('Generated with GitScope from loaded public GitHub metadata and optional edited introduction. Language labels do not measure proficiency. Counts are a snapshot.','')
  return lines.join('\n')
}
export function portfolioReport(portfolio: Portfolio, now = new Date()): AnalyticsReport {
  const rows: ReportValue[][] = [['Profile', '@'+portfolio.username, portfolio.profileUrl]]
  if (portfolio.introduction) rows.push(['Introduction',portfolio.title,portfolio.introduction])
  if (portfolio.stats) rows.push(['Public repositories',portfolio.stats.publicRepos,null],['Followers',portfolio.stats.followers,null])
  for (const project of portfolio.projects) rows.push(['Project',project.name,
    projectType(project)+' | '+(project.language ?? 'Language not reported')+' | '+project.stars+' stars | '+project.forks+' forks | '+project.url+' | '+(project.description || 'No public description provided.')])
  for (const language of portfolio.languages) rows.push(['Primary language',language.name,language.count+' selected project(s)'])
  return { title: 'Developer portfolio - '+portfolio.title, slug: portfolio.username+'-portfolio',
    exportedAt: now.toISOString(), notes:[portfolioCoverage(portfolio),'Based on public GitHub metadata and optional edited introduction. Language labels do not measure proficiency.'],
    columns:[{label:'Section',weight:1},{label:'Name / value',weight:1.6},{label:'Details',weight:4}], rows }
}

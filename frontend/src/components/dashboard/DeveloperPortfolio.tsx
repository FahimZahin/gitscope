import { useMemo, useState } from 'react'
import { Download, ExternalLink, FileCode, FileText } from 'lucide-react'
import type { DeveloperProfile, RepositoryOverview } from '../../types/github'
import { useRepositories } from '../../hooks/useRepositories'
import { buildPortfolio, createPortfolioHtml, createPortfolioMarkdown, defaultPortfolioOptions, portfolioCandidates, portfolioCoverage, portfolioFilename, portfolioReport, portfolioThemes, projectType, togglePortfolioProject, MAX_PORTFOLIO_PROJECTS, type Portfolio, type PortfolioOptions, type PortfolioTheme } from '../../utils/portfolio'
import { reportFilename } from '../../utils/reportExport'
import { createPortfolioPdf } from '../../utils/portfolioPdf'

const inputClass = 'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-content text-sm'
function Preview({ portfolio }: { portfolio: Portfolio }) {
  const theme = portfolioThemes[portfolio.theme]
  return <article className="space-y-5 rounded-2xl border p-5 sm:p-8" style={{ background:theme.background, color:theme.text, borderColor:theme.border }}>
    <header className="space-y-3 border-b pb-5" style={{ borderColor:theme.border }}>
      <p className="text-xs font-bold uppercase tracking-wide" style={{ color:theme.accent }}>Developer portfolio</p>
      <h2 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{portfolio.title}</h2>
      <a className="inline-flex items-center gap-1 text-sm font-medium underline" style={{ color:theme.accent }} href={portfolio.profileUrl} target="_blank" rel="noreferrer">@{portfolio.username} on GitHub<ExternalLink size={13}/></a>
      {portfolio.introduction && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" style={{ color:theme.muted }}>{portfolio.introduction}</p>}
      {portfolio.stats && <div className="flex flex-wrap gap-3">{[['Public repositories',portfolio.stats.publicRepos],['Followers',portfolio.stats.followers]].map(([label,value])=><div key={label} className="rounded-xl border px-4 py-3" style={{background:theme.surface,borderColor:theme.border}}><p className="text-xl font-bold">{value ?? 'Unavailable'}</p><p className="text-xs" style={{color:theme.muted}}>{label}</p></div>)}</div>}
    </header>
    <section><h3 className="text-lg font-semibold">Selected projects</h3><p className="mt-1 text-xs" style={{color:theme.muted}}>{portfolioCoverage(portfolio)}</p>
      {!portfolio.projects.length ? <p className="mt-3 text-sm" style={{color:theme.muted}}>No projects selected.</p> : <div className="mt-3 grid gap-3 sm:grid-cols-2">{portfolio.projects.map(project=><article key={project.url} className="min-w-0 space-y-3 rounded-xl border p-4" style={{background:theme.surface,borderColor:theme.border}}>
        <div className="flex flex-wrap items-start gap-2"><a href={project.url} target="_blank" rel="noreferrer" className="break-all font-semibold underline" style={{color:theme.accent}}>{project.name}</a><span className="rounded-full px-2 py-1 text-[10px] font-medium" style={{background:theme.accentSoft,color:theme.accent}}>{projectType(project)}</span></div>
        <p className="break-words text-sm" style={{color:theme.muted}}>{project.description || 'No public description provided.'}</p>
        <div className="flex flex-wrap justify-between gap-2 border-t pt-2 text-xs" style={{borderColor:theme.border,color:theme.muted}}><span>{project.language ?? 'Language not reported'}</span><span>{project.stars} stars · {project.forks} forks</span></div>
      </article>)}</div>}
    </section>
    {!!portfolio.languages.length && <section><h3 className="text-base font-semibold">Primary languages in selected projects</h3><div className="mt-3 flex flex-wrap gap-2">{portfolio.languages.map(language=><span key={language.name} className="rounded-full px-3 py-1.5 text-xs font-medium" style={{background:theme.accentSoft,color:theme.accent}}>{language.name} · {language.count}</span>)}</div></section>}
    <p className="text-xs" style={{color:theme.muted}}>Generated with GitScope from loaded public GitHub metadata and optional edited introduction. Counts are a snapshot; language labels do not measure proficiency.</p>
  </article>
}

function PortfolioEditor({ profile, data }: { profile: DeveloperProfile; data: RepositoryOverview }) {
  const candidates = useMemo(()=>portfolioCandidates(data.repositories),[data])
  const [options,setOptions] = useState<PortfolioOptions>(()=>defaultPortfolioOptions(profile,data))
  const [query,setQuery] = useState('')
  const [message,setMessage] = useState('')
  const [failed,setFailed] = useState(false)
  const portfolio = buildPortfolio(profile,data,options)
  const items = candidates.filter(repo=>repo.name.toLowerCase().includes(query.trim().toLowerCase()))
  function update<K extends keyof PortfolioOptions>(key: K, value: PortfolioOptions[K]) { setOptions(previous=>({...previous,[key]:value})) }

  function download(format: 'html' | 'md' | 'pdf') {
    try {
      let blob: Blob, filename: string
      if (format === 'pdf') {
        const now = new Date()
        const report = portfolioReport(portfolio, now)
        blob = new Blob([createPortfolioPdf(portfolio, now)], { type:'application/pdf' })
        filename = reportFilename(report,'pdf')
      } else {
        blob = new Blob([format === 'html' ? createPortfolioHtml(portfolio) : createPortfolioMarkdown(portfolio)], { type:format === 'html' ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8' })
        filename = portfolioFilename(portfolio,format)
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url; link.download = filename
      document.body.append(link)
      try { link.click() } finally { link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1000) }
      setFailed(false); setMessage(format.toUpperCase() + ' download requested.')
    } catch {
      setFailed(true); setMessage('Unable to export portfolio. Please retry.')
    }
  }
  return <section className="space-y-5" aria-label="Developer portfolio generator">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Portfolio builder</h2><p className="mt-1 text-sm text-muted">Customize a portfolio from the selected public profile. Changes stay in this page.</p></div><button type="button" onClick={()=>{setOptions(defaultPortfolioOptions(profile,data));setQuery('');setMessage('')}} className="rounded-xl border border-border px-3 py-2 text-sm font-medium">Reset</button></div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(250px,1fr)_minmax(0,2fr)]">
      <div className="space-y-4">
        <section className="panel space-y-4 p-5">
          <h3 className="font-semibold">Customize</h3>
          <label className="block text-sm text-muted">Display title<input maxLength={100} value={options.title} onChange={event=>update('title',event.target.value)} className={inputClass}/></label>
          <label className="block text-sm text-muted">Introduction<textarea maxLength={600} rows={5} value={options.introduction} onChange={event=>update('introduction',event.target.value)} className={inputClass} placeholder="Introduce the developer or describe the portfolio."/><span className="mt-1 block text-xs">{options.introduction.length}/600 characters</span></label>
          <label className="block text-sm text-muted">Theme<select aria-label="Portfolio theme" value={options.theme} onChange={event=>update('theme',event.target.value as PortfolioTheme)} className={inputClass}>{Object.entries(portfolioThemes).map(([key,theme])=><option key={key} value={key}>{theme.label}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={options.includeStats} onChange={event=>update('includeStats',event.target.checked)} className="accent-indigo-500"/>Include public profile counts</label>
        </section>
        <section className="panel space-y-3 p-5">
          <h3 className="font-semibold">Featured projects ({portfolio.projects.length}/{MAX_PORTFOLIO_PROJECTS})</h3><p className="text-xs text-muted">Defaults prioritize non-archived original repositories by stars. Forks and archived projects are labeled.</p>
          <label className="block text-xs text-muted">Search repositories<input value={query} onChange={event=>setQuery(event.target.value)} className={inputClass} placeholder="Repository name"/></label>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {items.map(repo=><label key={repo.id} className="flex min-w-0 items-start gap-2 rounded-lg border border-border p-2 text-sm"><input type="checkbox" checked={options.selectedIds.includes(repo.id)} disabled={options.selectedIds.length>=MAX_PORTFOLIO_PROJECTS && !options.selectedIds.includes(repo.id)} onChange={()=>setOptions(previous=>({...previous,selectedIds:togglePortfolioProject(previous.selectedIds,repo.id,candidates)}))} className="mt-1 shrink-0 accent-indigo-500"/><span className="min-w-0 break-all">{repo.name}<span className="block text-xs text-muted">{repo.stars} stars{repo.fork?' · Fork':''}{repo.archived?' · Archived':''}</span></span></label>)}
            {!items.length && <p className="text-sm text-muted">No matching public repositories.</p>}
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-border px-3 py-2 text-xs" onClick={()=>update('selectedIds',defaultPortfolioOptions(profile,data).selectedIds)}>Auto-select</button><button type="button" className="rounded-lg border border-border px-3 py-2 text-xs" onClick={()=>update('selectedIds',[])}>Clear</button></div>
        </section>
      </div>
      <div className="min-w-0 space-y-3">
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-semibold">Live preview</p><p className="text-xs text-muted">Standalone HTML is responsive and print-ready.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={()=>download('html')} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"><FileCode size={15}/>HTML</button>
            <button type="button" onClick={()=>download('md')} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs"><Download size={15}/>Markdown</button>
            <button type="button" onClick={()=>download('pdf')} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs"><FileText size={15}/>PDF summary</button>
          </div>
          {message && <p className={'w-full text-xs '+(failed?'text-red-500':'text-positive')} role={failed?'alert':'status'}>{message}</p>}
        </div>
        <Preview portfolio={portfolio}/>
      </div>
    </div>
  </section>
}

export default function DeveloperPortfolio({ profile }: { profile: DeveloperProfile }) {
  const { data, error, retry } = useRepositories(profile.username)
  if (error) return <section className="panel p-5" role="alert"><p className="text-sm text-red-500">{error}</p><button type="button" onClick={retry} className="mt-3 text-sm font-semibold text-primary">Retry repositories</button></section>
  if (!data) return <section className="panel p-5 text-sm text-muted" role="status">Loading public portfolio data…</section>
  return <PortfolioEditor profile={profile} data={data}/>
}

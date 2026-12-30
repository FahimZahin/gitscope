import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, X, Trophy, ExternalLink, LoaderCircle } from 'lucide-react'
import { fetchDeveloperProfile, fetchRepositories, fetchContributions } from '../../services/githubApi'
import { addLeaderboardName, validLeaderboardNames, createLeaderboard, loadLeaderboard, rankLeaderboard, contributionWindow, leaderboardMetrics, leaderboardReport, MAX_LEADERBOARD_DEVELOPERS, type LeaderboardMetric, type LeaderboardSnapshot } from '../../utils/leaderboard'
import { isValidUsername } from '../../utils/githubUsername'
import type { SavedProfile } from '../../utils/savedProfiles'
import ReportExport from '../ui/ReportExport'

const fetchers={profile:fetchDeveloperProfile,repositories:fetchRepositories,contributions:fetchContributions}
const format=(value:number)=>value.toLocaleString('en-US')
const control='rounded-xl border border-border bg-background px-3 py-2 text-sm text-content disabled:opacity-50'

export default function DeveloperLeaderboard({ initialUsername, saved, onOpen }: { initialUsername:string; saved:SavedProfile[]; onOpen:(username:string)=>void }) {
  const [names,setNames]=useState<string[]>(()=>isValidUsername(initialUsername)?[initialUsername]:[])
  const [input,setInput]=useState('')
  const [metric,setMetric]=useState<LeaderboardMetric>('followers')
  const [snapshot,setSnapshot]=useState<LeaderboardSnapshot|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>controller.current?.abort(),[])

  function add(value:string) {
    const result=addLeaderboardName(names,value)
    if (!result.ok) {setError(result.error);return}
    setNames(result.names);setSnapshot(null);setError('');setInput('')
  }
  function submit(event:FormEvent<HTMLFormElement>) {event.preventDefault();add(input)}
  function run() {
    if (busy) return
    if (!validLeaderboardNames(names)) {setError('Select between two and six distinct developers.');return}
    controller.current?.abort()
    const request=new AbortController()
    controller.current=request
    const now=new Date().toISOString()
    setSnapshot(createLeaderboard(names,metric,now));setBusy(true);setError('')
    void loadLeaderboard(names,metric,fetchers,request.signal,next=>{if (!request.signal.aborted) setSnapshot(next)},now)
      .catch(()=>{if(!request.signal.aborted) setError('Unable to run leaderboard.')})
      .finally(()=>{if(!request.signal.aborted) setBusy(false)})
  }
  function cancel() {
    controller.current?.abort();controller.current=null;setBusy(false);setSnapshot(null)
  }
  const rows=snapshot?rankLeaderboard(snapshot.rows):[]
  const ranked=rows.filter(row=>row.rank!==null)
  const max=ranked[0]?.value??0
  const period=snapshot?.metric==='contributions'?contributionWindow(snapshot.asOf):null

  return <div className="space-y-5">
    <section className="panel space-y-4 p-5 sm:p-6">
      <div><h2 className="text-lg font-semibold">Build a leaderboard</h2><p className="mt-1 text-sm text-muted">Select 2–6 developers and one metric. Rankings apply only to this group.</p></div>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="min-w-44 flex-1 text-sm font-medium">GitHub username<input value={input} maxLength={39} disabled={busy} onChange={event=>setInput(event.target.value)} placeholder="Enter username" className={'mt-1 block w-full '+control}/></label>
        <button type="submit" disabled={busy||names.length>=MAX_LEADERBOARD_DEVELOPERS} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"><Plus size={16}/>Add developer</button>
      </form>
      {saved.length>0 && <label className="block text-sm font-medium">Add a saved profile<select value="" disabled={busy||names.length>=MAX_LEADERBOARD_DEVELOPERS} className={'mt-1 block w-full max-w-md '+control} onChange={event=>{if(event.target.value)add(event.target.value)}}>
        <option value="">Choose a bookmark</option>{saved.filter(profile=>!names.some(name=>name.toLowerCase()===profile.username.toLowerCase())).map(profile=><option key={profile.username} value={profile.username}>{profile.name} (@{profile.username})</option>)}
      </select></label>}
      <div className="flex flex-wrap items-center gap-2" aria-label="Selected developers">
        {names.map(name=><button key={name} type="button" disabled={busy} aria-label={'Remove @'+name} onClick={()=>{setNames(names.filter(value=>value!==name));setSnapshot(null);setError('')}} className="inline-flex items-center gap-2 rounded-full border border-border bg-primary-soft px-3 py-1.5 text-sm text-primary disabled:opacity-50">@{name}<X size={14}/></button>)}
        <span className="text-xs text-muted">{names.length}/{MAX_LEADERBOARD_DEVELOPERS} selected</span>
      </div>
      <label className="block max-w-md text-sm font-medium">Ranking metric<select aria-label="Ranking metric" value={metric} disabled={busy} onChange={event=>{setMetric(event.target.value as LeaderboardMetric);setSnapshot(null);setError('')}} className={'mt-1 block w-full '+control}>{Object.entries(leaderboardMetrics).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}</select></label>
      <p className="text-xs text-muted">{leaderboardMetrics[metric].description}</p>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy||names.length<2} onClick={run} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy?<LoaderCircle size={16} className="animate-spin motion-reduce:animate-none"/>:<Trophy size={16}/>} {busy?'Loading…':'Rank developers'}</button>
        {busy&&<button type="button" onClick={cancel} className="rounded-xl border border-border px-4 py-2 text-sm">Cancel</button>}
      </div>
    </section>
    {snapshot ? <section className="panel space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{leaderboardMetrics[snapshot.metric].label} leaderboard</h2>
        <p role="status" className="mt-1 text-xs text-muted">{ranked.length} of {rows.length} ranked · {busy?'Loading sequentially':'Snapshot complete'}{period?' · '+period.first+' to '+period.last+' UTC':''}</p></div>
        <ReportExport disabled={busy||!ranked.length} privateData={snapshot.metric==='contributions'} create={()=>leaderboardReport(snapshot)}/></div>
      {snapshot.rateLimited&&<p role="alert" className="rounded-xl border border-border p-3 text-sm text-amber-500">A request limit stopped remaining loads. Try again after your cooldown.</p>}
      <div className="space-y-2">
        {rows.map(row=><article key={row.username.toLowerCase()} className="min-w-0 rounded-xl border border-border p-3 sm:p-4">
          <div className="flex items-start gap-3">
            <div className={'flex size-10 shrink-0 items-center justify-center rounded-xl font-bold '+(row.rank===1?'bg-primary-soft text-primary':'bg-background text-muted')} aria-label={row.rank!==null?'Rank '+row.rank:'Unranked'}>{row.rank??'—'}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>onOpen(row.username)} className="break-all text-left text-sm font-semibold text-content hover:text-primary hover:underline">{row.name??'@'+row.username}</button>{row.name&&<span className="break-all text-xs text-muted">@{row.username}</span>}<a href={'https://github.com/'+encodeURIComponent(row.username)} target="_blank" rel="noreferrer" aria-label={'View @'+row.username+' on GitHub'} className="text-muted hover:text-primary"><ExternalLink size={14}/></a></div>
              {row.rank!==null?<div className="mt-3 h-2 overflow-hidden rounded-full bg-background" aria-hidden="true"><div className="h-full rounded-full bg-indigo-500" style={{width:max>0?(row.value! / max*100)+'%':'0%'}}/></div>:<p className="mt-2 text-xs text-muted">{row.status==='pending'?'Waiting…':row.status==='loading'?'Loading…':row.reason}</p>}
            </div>
            <span className="shrink-0 text-lg font-bold tabular-nums">{row.value!==null?format(row.value):'—'}</span>
          </div>
        </article>)}
      </div>
      <p className="text-xs text-muted">Equal values share a rank. Unavailable data is not zero. Counts reflect the available snapshot, not developer skill, quality or productivity.</p>
    </section>:<section className="panel p-8 text-center"><Trophy className="mx-auto mb-3 text-primary" size={30}/><h2 className="font-semibold">Ready to rank</h2><p className="mt-2 text-sm text-muted">Add developers and choose a metric to compare them.</p></section>}
  </div>
}

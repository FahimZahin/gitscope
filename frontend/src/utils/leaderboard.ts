import type { DeveloperProfile, RepositoryOverview, ContributionCalendar } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'
import { isValidUsername } from './githubUsername.ts'

export const MAX_LEADERBOARD_DEVELOPERS = 6
export const leaderboardMetrics = {
  followers: {label:'Followers', description:'Public GitHub follower count.'},
  repositories: {label:'Public repositories', description:'Public repository count on the GitHub profile.'},
  stars: {label:'Repository stars', description:'Sum of stars across all loaded public repositories, including forks and archived projects. Incomplete lists are unranked.'},
  forks: {label:'Repository forks', description:'Sum of fork counts across all loaded public repositories, including forks and archived projects. Incomplete lists are unranked.'},
  contributions: {label:'90-day contributions', description:'Contributions visible to the current GitHub session during the same 90 completed UTC dates. Missing dates are unranked.'},
} as const
export type LeaderboardMetric = keyof typeof leaderboardMetrics
export type LeaderboardRow = { username: string; name: string | null; value: number | null; status: 'pending'|'loading'|'ready'|'unavailable'; reason: string }
export type RankedRow = LeaderboardRow & {rank: number | null}
export type LeaderboardSnapshot = { metric: LeaderboardMetric; asOf: string; rows: LeaderboardRow[]; rateLimited: boolean }
export type LeaderboardFetchers = {
  profile: (username: string, signal: AbortSignal)=>Promise<DeveloperProfile>
  repositories: (username: string, signal: AbortSignal)=>Promise<RepositoryOverview>
  contributions: (username: string, signal: AbortSignal)=>Promise<ContributionCalendar>
}

const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const dayMs = 86400000
export function contributionWindow(asOf: string) {
  const now = new Date(asOf)
  const today = Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())
  return {first:new Date(today-90*dayMs).toISOString().slice(0,10),last:new Date(today-dayMs).toISOString().slice(0,10)}
}

export function addLeaderboardName(names: string[], raw: string): {ok:true;names:string[]}|{ok:false;error:string} {
  const normalized = raw.trim()
  if (!isValidUsername(normalized)) return {ok:false,error:'Enter a valid GitHub username.'} as const
  if (names.some(name=>name.toLowerCase()===normalized.toLowerCase())) return {ok:false,error:'This developer is already selected.'} as const
  if (names.length>=MAX_LEADERBOARD_DEVELOPERS) return {ok:false,error:'Select up to six developers.'} as const
  return {ok:true,names:[...names,normalized]} as const
}
export function validLeaderboardNames(names: string[]) {
  return names.length>=2 && names.length<=MAX_LEADERBOARD_DEVELOPERS && names.every(isValidUsername)
    && new Set(names.map(name=>name.toLowerCase())).size===names.length
}
const unavailable = (message: string) => ({value:null,reason:message})
const available = (value: number) => ({value,reason:''})

export function leaderboardValue(metric: LeaderboardMetric, profile: DeveloperProfile,
                                  repositories: RepositoryOverview | null, calendar: ContributionCalendar | null, asOf: string) {
  if (metric==='followers' || metric==='repositories') {
    const value = metric==='followers' ? profile.followers : profile.publicRepos
    return count(value) ? available(value) : unavailable('Profile count unavailable.')
  }
  if (metric==='stars' || metric==='forks') {
    if (!repositories || repositories.truncated || repositories.repositories.length!==profile.publicRepos
        || new Set(repositories.repositories.map(repo=>repo.id)).size!==repositories.repositories.length) {
      return unavailable('Complete public repository list unavailable.')
    }
    const values = repositories.repositories.map(repo=>repo[metric])
    if (!values.every(count)) return unavailable('Repository count unavailable.')
    const total = values.reduce((sum,value)=>sum+value,0)
    return count(total) ? available(total) : unavailable('Repository count unavailable.')
  }
  const {first,last}=contributionWindow(asOf)
  const expected = new Set(Array.from({length:90},(_,index)=>new Date(Date.parse(first)+index*dayMs).toISOString().slice(0,10)))
  const days = calendar?.days.filter(day=>day.date>=first && day.date<=last) ?? []
  const unique = new Set(days.map(day=>day.date))
  if (days.length!==90 || unique.size!==90 || !days.every(day=>expected.has(day.date)&&count(day.count))) return unavailable('Complete 90-day calendar unavailable.')
  const total = days.reduce((sum,day)=>sum+day.count,0)
  return count(total) ? available(total) : unavailable('Contribution count unavailable.')
}

export function createLeaderboard(names: string[], metric: LeaderboardMetric, asOf = new Date().toISOString()): LeaderboardSnapshot {
  return {metric,asOf,rateLimited:false,rows:names.map(username=>({username,name:null,value:null,status:'pending',reason:''}))}
}

export function rankLeaderboard(rows: LeaderboardRow[]): RankedRow[] {
  const sorted = [...rows].sort((a,b)=>{
    const aReady=a.status==='ready' && count(a.value), bReady=b.status==='ready' && count(b.value)
    if (aReady && bReady) return b.value!-a.value! || a.username.toLowerCase().localeCompare(b.username.toLowerCase())
    if (aReady!==bReady) return aReady ? -1 : 1
    return a.username.toLowerCase().localeCompare(b.username.toLowerCase())
  })
  let previous: number|null=null, rank=0
  return sorted.map((row,index)=>{
    if (row.status!=='ready'||!count(row.value)) return {...row,rank:null}
    if (previous!==row.value) rank=index+1
    previous=row.value
    return {...row,rank}
  })
}

/** Explicit, bounded, serial fetches. A 429 stops all remaining requests; cancellation stops publication. */
export async function loadLeaderboard(names: string[], metric: LeaderboardMetric, fetchers: LeaderboardFetchers, signal: AbortSignal,
                                      onUpdate: (snapshot: LeaderboardSnapshot)=>void, asOf = new Date().toISOString()) {
  if (!validLeaderboardNames(names) || !Object.hasOwn(leaderboardMetrics,metric)) throw new Error('Invalid leaderboard selection.')
  let snapshot=createLeaderboard(names,metric,asOf)
  function publish(index: number, patch: Partial<LeaderboardRow>, rateLimited=snapshot.rateLimited) {
    if (signal.aborted) return
    snapshot={...snapshot,rateLimited,rows:snapshot.rows.map((row,i)=>i===index ? {...row,...patch}:row)}
    onUpdate(snapshot)
  }
  for (const [index,username] of names.entries()) {
    if (signal.aborted) return
    if (snapshot.rateLimited) {publish(index,{status:'unavailable',reason:'Skipped after a request limit.'});continue}
    publish(index,{status:'loading'})
    try {
      const profile=await fetchers.profile(username,signal)
      if (signal.aborted) return
      if (!isValidUsername(profile.username)||profile.username.toLowerCase()!==username.toLowerCase()) {
        publish(index,{status:'unavailable',reason:'GitHub returned a different username; search again.'});continue
      }
      publish(index,{name: typeof profile.name==='string' ? profile.name.trim().slice(0,120) || profile.username : profile.username,username:profile.username})
      const repositories=metric==='stars'||metric==='forks' ? await fetchers.repositories(profile.username,signal):null
      if (signal.aborted) return
      const calendar=metric==='contributions' ? await fetchers.contributions(profile.username,signal):null
      if (signal.aborted) return
      const result=leaderboardValue(metric,profile,repositories,calendar,asOf)
      publish(index,{...result,status:result.value===null?'unavailable':'ready'})
    } catch (error) {
      if (signal.aborted) return
      const status=typeof error==='object' && error!==null && 'status' in error ? error.status : null
      publish(index,{status:'unavailable',reason:status===429?'Request limit reached; try again after the cooldown.':status===404?'Developer or metric not found.':'Unable to load this metric.'}, status===429)
    }
  }
}

export function leaderboardReport(snapshot: LeaderboardSnapshot, now = new Date()): AnalyticsReport {
  const metric=leaderboardMetrics[snapshot.metric]
  const period=snapshot.metric==='contributions'?contributionWindow(snapshot.asOf):null
  return {title:'Developer leaderboard - '+metric.label,slug:'leaderboard-'+snapshot.metric,exportedAt:now.toISOString(),
    notes:['Selected group only. Counts do not measure skill, quality or productivity.',metric.description,
      'Snapshot started '+snapshot.asOf+(period?' | UTC dates '+period.first+' to '+period.last:''), 'Unavailable data is unranked. Equal values share rank.'],
    columns:[{label:'Rank',weight:0.7},{label:'Username',weight:1.4},{label:metric.label,weight:1.3},{label:'Availability',weight:2.5}],
    rows:rankLeaderboard(snapshot.rows).map(row=>[row.rank,row.username,row.value,row.status==='ready'?'Available':row.reason || 'Not loaded'])}
}

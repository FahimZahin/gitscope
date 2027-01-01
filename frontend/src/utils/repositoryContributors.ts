import type { RepositoryCommitHistory } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

export type ContributorSort = 'commits' | 'recent' | 'login'
export interface RankedContributor {
  login: string
  rank: number
  commits: number
  share: number
  activeDays: number
  first: string
  latest: string
}

export function summarizeRepositoryContributors(history: RepositoryCommitHistory) {
  const byLogin = new Map<string, {login:string; commits:number; days:Set<string>; first:string; latest:string}>()
  const chronologically = [...history.commits].sort((a,b)=>Date.parse(b.committedAt)-Date.parse(a.committedAt) || a.sha.localeCompare(b.sha))
  let unlinked = 0
  for (const commit of chronologically) {
    if (!commit.authorLogin) {
      unlinked++
      continue
    }
    const key = commit.authorLogin.toLowerCase()
    const stamp = new Date(commit.committedAt).toISOString()
    const existing = byLogin.get(key)
    if (existing) {
      existing.commits++
      existing.days.add(stamp.slice(0,10))
      existing.first = stamp
    } else {
      byLogin.set(key,{login:commit.authorLogin,commits:1,days:new Set([stamp.slice(0,10)]),first:stamp,latest:stamp})
    }
  }
  const total = history.commits.length
  const share = (count:number) => total ? count/total*100 : null
  const sorted = [...byLogin.values()].sort((a,b)=>b.commits-a.commits || a.login.localeCompare(b.login,'en',{sensitivity:'base'}))
  const ranked: RankedContributor[] = []
  sorted.forEach((row,index)=>{
    const previous=ranked[index-1]
    ranked.push({login:row.login,rank:previous && previous.commits===row.commits?previous.rank:index+1,
      commits:row.commits,share:row.commits/total*100,activeDays:row.days.size,first:row.first,latest:row.latest})
  })
  const linked = total-unlinked
  return {total, linked, unlinked, linkedShare:share(linked), unlinkedShare:share(unlinked),
    topThreeShare:ranked.length?share(ranked.slice(0,3).reduce((sum,row)=>sum+row.commits,0)):null, ranked}
}

export function filterRepositoryContributors(rows: RankedContributor[], query = '', sort: ContributorSort = 'commits') {
  const term = query.trim().replace(/^@/,'').toLowerCase()
  return rows.filter(row=>row.login.toLowerCase().includes(term)).sort((a,b)=>{
    if(sort==='recent') return Date.parse(b.latest)-Date.parse(a.latest) || a.rank-b.rank || a.login.localeCompare(b.login)
    if(sort==='login') return a.login.localeCompare(b.login,'en',{sensitivity:'base'})
    return a.rank-b.rank || a.login.localeCompare(b.login,'en',{sensitivity:'base'})
  })
}

export function repositoryContributorReport(owner:string,name:string,history:RepositoryCommitHistory,now=new Date()):AnalyticsReport {
  const s=summarizeRepositoryContributors(history)
  const percent=(value:number|null)=>value===null?null:Number(value.toFixed(2))
  return {
    title:'Repository contributor sample - '+owner+'/'+name,slug:owner+'-'+name+'-contributors',exportedAt:now.toISOString(),
    notes:['Default branch: '+(history.branch??'None')+'; captured '+history.asOf+' UTC.',
      'Up to 50 loaded commits; '+(history.truncated?'older history exists.':'all returned commits in bounded history.')+
        ' Sample size: '+s.total+'; linked commits: '+s.linked+'; unlinked commits: '+s.unlinked+'.',
      'Distinct linked accounts: '+s.ranked.length+'; unlinked commits are not treated as one contributor. Shares use all loaded commits.',
      'Authors are linked GitHub accounts, grouped case-insensitively; co-authors and committers are not inferred. Equal counts share competition rank.',
      'Active days and first/latest refer to committed dates in UTC in the sample only; not all-time contribution counts, work hours or quality. Export ignores current filter.'],
    columns:[{label:'Rank'},{label:'Linked account',weight:1.4},{label:'Sample commits'},{label:'Sample share (%)'},{label:'UTC active days'},{label:'First observed (UTC)',weight:1.5},{label:'Latest observed (UTC)',weight:1.5}],
    rows:[...s.ranked.map(row=>[row.rank,row.login,row.commits,percent(row.share),row.activeDays,row.first,row.latest]),
      ...(s.unlinked?[ [null,'Unlinked commits (not a person)',s.unlinked,percent(s.unlinkedShare),null,null,null] ]:[])],
  }
}

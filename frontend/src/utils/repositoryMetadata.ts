import type { RepositoryProjectMetadata } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

const text = (value:unknown,max:number):value is string => typeof value==='string' && value.trim().length>0 && value.length<=max && Array.from(value).every(char=>{const code=char.charCodeAt(0);return code>=32 && (code<127 || code>159)})
export const metadataFlags = ['empty','template','issuesEnabled','pullRequestsEnabled','wikiEnabled','discussionsEnabled'] as const

export function isRepositoryProjectMetadata(value:unknown): value is RepositoryProjectMetadata {
  if (!value || typeof value!=='object') return false
  const data=value as RepositoryProjectMetadata
  return typeof data.asOf==='string' && Number.isFinite(Date.parse(data.asOf))
    && (data.license===null || Boolean(data.license && text(data.license.name,256)
      && (data.license.spdxId===null || text(data.license.spdxId,128)) && typeof data.license.pseudoLicense==='boolean'))
    && (data.defaultBranch===null || text(data.defaultBranch,1024))
    && (data.homepage===null || text(data.homepage,2048))
    && metadataFlags.every(key=>typeof data[key]==='boolean')
    && Number.isSafeInteger(data.topicCount) && data.topicCount>=0 && data.topicCount<=2147483647
    && typeof data.topicsTruncated==='boolean' && Array.isArray(data.topics) && data.topics.length<=20
    && data.topics.every(topic=>text(topic,128)) && new Set(data.topics.map(topic=>topic.toLowerCase())).size===data.topics.length
    && (data.topicsTruncated ? data.topics.length===20 && data.topicCount>20 : data.topics.length===data.topicCount)
}

export function licenseStatus(data:RepositoryProjectMetadata):'not-reported'|'identified'|'unclassified' {
  if (!data.license) return 'not-reported'
  return data.license.pseudoLicense || !data.license.spdxId || ['NOASSERTION','NONE'].includes(data.license.spdxId.toUpperCase()) ? 'unclassified' : 'identified'
}

export function filterTopics(data:RepositoryProjectMetadata, query='') {
  return data.topics.filter(topic=>topic.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.localeCompare(b,'en'))
}

export function repositoryMetadataReport(owner:string,name:string,data:RepositoryProjectMetadata,now=new Date()):AnalyticsReport {
  const flags=['Empty repository','Template repository','Issues enabled','Pull requests enabled','Wiki enabled','Discussions enabled']
  const status={'not-reported':'No license reported','identified':'GitHub identified a license','unclassified':'Unclassified license metadata'}[licenseStatus(data)]
  return {title:'Repository project metadata - '+owner+'/'+name,slug:owner+'-'+name+'-metadata',exportedAt:now.toISOString(),
    notes:['Captured '+data.asOf+' UTC. GitHub-reported metadata; not a legal conclusion about licensing or reuse.',
      'Repository feature settings do not verify documentation, security or contribution quality.',
      'Topics: '+data.topics.length+' loaded of '+data.topicCount+'; truncated: '+data.topicsTruncated+'. All loaded topics included. Homepage is owner-supplied text.'],
    columns:[{label:'Field'},{label:'Reported value',weight:3}],
    rows:[['License detection',status],['License name',data.license?.name??null],['SPDX identifier',data.license?.spdxId??null],
      ['Default branch',data.defaultBranch],['Homepage',data.homepage],
      ...metadataFlags.map((key,i)=>[flags[i],data[key]?'Yes':'No']),
      ['Reported topics',data.topicCount],...filterTopics(data).map(topic=>['Topic',topic])]}
}

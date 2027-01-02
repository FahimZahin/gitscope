import type { RepositoryLanguageComposition } from '../types/github'
import type { AnalyticsReport } from './reportExport.ts'

const validCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 2147483647

export function isRepositoryLanguageComposition(value: unknown): value is RepositoryLanguageComposition {
  if (!value || typeof value !== 'object') return false
  const data = value as RepositoryLanguageComposition
  if (typeof data.asOf !== 'string' || !Number.isFinite(Date.parse(data.asOf)) ||
      !validCount(data.totalBytes) || !validCount(data.totalCount) || typeof data.truncated !== 'boolean' ||
      !Array.isArray(data.languages) || data.languages.length > 100 ||
      !data.languages.every(row => row && typeof row.name === 'string' && row.name.trim() && row.name.length <= 128 &&
        validCount(row.bytes) && row.bytes > 0) ||
      new Set(data.languages.map(row => row.name.toLowerCase())).size !== data.languages.length) return false
  const bytes = data.languages.reduce((sum,row)=>sum+row.bytes,0)
  return data.truncated
    ? data.languages.length === 100 && data.totalCount > 100 && data.totalBytes - bytes >= data.totalCount - 100
    : data.languages.length === data.totalCount && bytes === data.totalBytes
}

export function summarizeRepositoryLanguages(data: RepositoryLanguageComposition) {
  const share = (bytes:number) => data.totalBytes === 0 ? null : bytes/data.totalBytes*100
  const rows = [...data.languages].sort((a,b)=>b.bytes-a.bytes || a.name.localeCompare(b.name,'en'))
    .map(row=>({...row,share:share(row.bytes)}))
  const loadedBytes = rows.reduce((sum,row)=>sum+row.bytes,0)
  return {rows, dominant:rows[0]??null, loadedBytes, omittedBytes:data.totalBytes-loadedBytes,
    omittedCount:data.totalCount-rows.length, coverage:share(loadedBytes), omittedShare:share(data.totalBytes-loadedBytes)}
}

export function filterRepositoryLanguages(data: RepositoryLanguageComposition, query = '', sort: 'size'|'name' = 'size') {
  const rows = summarizeRepositoryLanguages(data).rows.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase()))
  return sort==='name'?rows.sort((a,b)=>a.name.localeCompare(b.name,'en')):rows
}

export function repositoryLanguageReport(owner:string,name:string,data:RepositoryLanguageComposition,now=new Date()):AnalyticsReport {
  const summary=summarizeRepositoryLanguages(data)
  const percent=(value:number|null)=>value===null?null:Number(value.toFixed(2))
  return {
    title:'Repository language composition - '+owner+'/'+name,slug:owner+'-'+name+'-languages',exportedAt:now.toISOString(),
    notes:['Captured '+data.asOf+' UTC. GitHub-reported classified bytes: '+data.totalBytes+'; language count: '+data.totalCount+'.',
      'Up to 100 languages loaded by byte size; unlisted languages: '+summary.omittedCount+'; unlisted bytes: '+summary.omittedBytes+'.',
      'Shares use total classified bytes, not repository disk size, line counts, code quality or developer effort. All loaded languages included regardless of filter.'],
    columns:[{label:'Language',weight:2},{label:'Classified bytes'},{label:'Share (%)'}],
    rows:[...summary.rows.map(row=>[row.name,row.bytes,percent(row.share)]),
      ...(data.truncated?[[ 'Unlisted languages ('+summary.omittedCount+')',summary.omittedBytes,percent(summary.omittedShare)]]:[])],
  }
}

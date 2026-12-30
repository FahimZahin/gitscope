import { isMonitorView, type MonitorView } from '../utils/repositoryMonitor.ts'
import { isValidUsername } from '../utils/githubUsername.ts'

export type MonitorAction = { kind: 'list' | 'readAll' } | { kind: 'add'; username: string; repositoryId: number } |
  { kind: 'check' | 'remove' | 'read'; id: number } | { kind: 'automatic'; id: number; enabled: boolean }

export function monitorRoute(action: MonitorAction): { path: string; method: 'GET' | 'POST' | 'DELETE' } {
  const base = '/api/repository-monitor'
  if (action.kind === 'list') return { path: base, method: 'GET' }
  if (action.kind === 'readAll') return { path: base + '/alerts/read-all', method: 'POST' }
  if (action.kind === 'add') {
    if (!isValidUsername(action.username) || !Number.isSafeInteger(action.repositoryId) || action.repositoryId <= 0) throw new Error('Invalid repository selection.')
    return { path: base + '/watch/' + encodeURIComponent(action.username) + '/' + action.repositoryId, method: 'POST' }
  }
  if (!('id' in action) || !Number.isSafeInteger(action.id) || action.id <= 0) throw new Error('Invalid selection.')
  if (action.kind === 'automatic') {
    if (typeof action.enabled !== 'boolean') throw new Error('Invalid automatic check preference.')
    return { path: base + '/watch/' + action.id + '/automatic/' + action.enabled, method: 'POST' }
  }
  if (action.kind === 'read') return { path: base + '/alerts/' + action.id + '/read', method: 'POST' }
  return { path: base + '/watch/' + action.id + (action.kind === 'check' ? '/check' : ''), method: action.kind === 'remove' ? 'DELETE' : 'POST' }
}

export async function requestMonitor(csrf: string, action: MonitorAction, signal?: AbortSignal): Promise<MonitorView> {
  const { path, method } = monitorRoute(action)
  const response = await fetch(path, { method, signal, credentials: 'same-origin', cache: 'no-store',
    headers: { Accept: 'application/json', 'X-GitScope-CSRF': csrf } })
  if (!response.ok) {
    let error = 'Unable to access repository monitoring.'
    try { const body = await response.json(); if (typeof body?.message === 'string') error = body.message } catch { /* fallback */ }
    throw new Error(error)
  }
  const data: unknown = await response.json()
  if (!isMonitorView(data)) throw new Error('Invalid repository monitoring response.')
  return data
}

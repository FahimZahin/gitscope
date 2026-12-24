import type { DeveloperRepository } from '../types/github'

const palette = ['#6366f1', '#f97316', '#eab308', '#10b981', '#0ea5e9', '#ec4899']

export function languageColor(language: string | null): string {
  if (!language) return '#94a3b8'
  let hash = 0
  for (const char of language) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]
}

export function summarizeLanguages(repositories: DeveloperRepository[]) {
  const counts = new Map<string, number>()
  for (const repository of repositories) {
    if (repository.language) {
      counts.set(repository.language, (counts.get(repository.language) ?? 0) + 1)
    }
  }

  const total = [...counts.values()].reduce((sum, count) => sum + count, 0)

  return [...counts.entries()]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([name, value]) => ({
      name,
      value,
      percentage: total ? value / total * 100 : 0,
      color: languageColor(name),
    }))
}

import { useState } from 'react'
import {
  BookOpen,
  GitFork,
  Search,
  Star,
  Clock3,
} from 'lucide-react'

import type { DeveloperRepository } from '../../types/github'
import {
  defaultRepositoryFilters, filterRepositories, languageColor,
  type RepositoryFilters, type RepositoryKind, type RepositoryStatus, type RepositorySort,
} from '../../utils/repositoryAnalytics'

interface RepositoryListProps {
  username: string
  repositories: DeveloperRepository[]
}

const PAGE_SIZE = 10

export default function RepositoryList({ username, repositories }: RepositoryListProps) {
  const [filters, setFilters] = useState<RepositoryFilters>(defaultRepositoryFilters)
  const [page, setPage] = useState(1)
  const languages = [...new Set(repositories.flatMap((repository) =>
    repository.language ? [repository.language] : [],
  ))].sort((a, b) => a.localeCompare(b))
  const filtered = filterRepositories(repositories, filters)

  function updateFilter<K extends keyof RepositoryFilters>(key: K, value: RepositoryFilters[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }))
    setPage(1)
  }

  function resetFilters() {
    setFilters(defaultRepositoryFilters)
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col justify-between gap-5 p-5 sm:p-6 xl:flex-row xl:items-center">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Repository overview
          </h2>

          <p className="mt-1 text-sm text-muted">
            {filtered.length} of {repositories.length} loaded public repositories
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative">
            <Search
              size={16}
              className="absolute top-3 left-3 text-muted"
            />

            <input
              value={filters.query}
              onChange={(event) => updateFilter('query', event.target.value)}
              placeholder="Find a repository..."
              aria-label="Filter repositories"
              className="h-10 w-full rounded-xl border border-border bg-background pr-3 pl-9 text-sm placeholder:text-muted sm:w-56"
            />
          </div>

          <select
            value={filters.sort}
            onChange={(event) => updateFilter('sort', event.target.value as RepositorySort)}
            aria-label="Sort repositories"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-content"
          >
            <option value="stars">Most stars</option>
            <option value="forks">Most forks</option>
            <option value="updated">Recently updated</option>
            <option value="created">Recently created</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
        <select aria-label="Filter by language" value={filters.language}
          onChange={(event) => updateFilter('language', event.target.value)}
          className="min-w-0 max-w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
          <option value="">All languages</option>
          {languages.map((language) => <option key={language} value={language}>{language}</option>)}
        </select>
        <select aria-label="Filter repository origin" value={filters.kind}
          onChange={(event) => updateFilter('kind', event.target.value as RepositoryKind)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
          <option value="all">All origins</option>
          <option value="original">Original</option>
          <option value="forked">Forked</option>
        </select>
        <select aria-label="Filter archive status" value={filters.status}
          onChange={(event) => updateFilter('status', event.target.value as RepositoryStatus)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
          <option value="all">All statuses</option>
          <option value="active">Non-archived</option>
          <option value="archived">Archived</option>
        </select>
        <button type="button" onClick={resetFilters} className="text-xs font-semibold text-primary hover:underline">
          Reset filters
        </button>
      </div>

      <div className="divide-y divide-border border-t border-border">
        {visible.map((repository) => (
          <article
            key={repository.id}
            className="flex flex-col gap-4 px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6 lg:flex-row lg:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <BookOpen size={17} className="text-muted" />

                <h3 className="break-all text-sm font-semibold text-primary">
                  <a
                    href={`https://github.com/${encodeURIComponent(username)}/${encodeURIComponent(repository.name)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {repository.name}
                  </a>
                </h3>

                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted">
                  {repository.fork ? 'Fork' : 'Original'}
                </span>
                {repository.archived && <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-600 dark:text-amber-400">Archived</span>}
              </div>

              <p className="mt-2 text-sm leading-5 text-muted">
                {repository.description || 'No description provided.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-muted">
              <span className="flex items-center gap-2 lg:w-28">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: languageColor(repository.language) }}
                />
                {repository.language ?? 'Not specified'}
              </span>

              <span className="flex items-center gap-1.5 lg:w-14">
                <Star size={15} />
                {repository.stars}
              </span>

              <span className="flex items-center gap-1.5 lg:w-14">
                <GitFork size={15} />
                {repository.forks}
              </span>

              <span className="flex items-center gap-1.5 lg:w-28">
                <Clock3 size={14} />
                {new Date(repository.updatedAt).toLocaleDateString('en-US')}
              </span>
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <Search size={28} className="text-muted" />

            <p className="font-medium">{repositories.length ? 'No matching repositories' : 'No public repositories'}</p>

            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-medium text-primary hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-border p-5 text-sm">
          <button type="button" disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
            className="rounded-lg border border-border px-3 py-2 disabled:opacity-40">
            Previous
          </button>
          <span className="text-muted">Page {currentPage} of {totalPages}</span>
          <button type="button" disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
            className="rounded-lg border border-border px-3 py-2 disabled:opacity-40">
            Next
          </button>
        </div>
      )}
    </section>
  )
}
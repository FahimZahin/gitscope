import { useState } from 'react'
import {
  BookOpen,
  GitFork,
  Search,
  Star,
  Clock3,
} from 'lucide-react'

import type { DeveloperRepository } from '../../types/github'
import { languageColor } from '../../utils/repositoryAnalytics'

interface RepositoryListProps {
  username: string
  repositories: DeveloperRepository[]
}

const PAGE_SIZE = 10

export default function RepositoryList({ username, repositories }: RepositoryListProps) {
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState('stars')
  const [page, setPage] = useState(1)

  const filtered = repositories
    .filter((repository) => {
      const term = query.trim().toLowerCase()

      return (
        repository.name.toLowerCase().includes(term) ||
        (repository.language ?? '').toLowerCase().includes(term) ||
        (repository.description ?? '').toLowerCase().includes(term)
      )
    })
    .sort((a, b) => {
      if (sortBy === 'forks') return b.forks - a.forks
      if (sortBy === 'updated') return Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      return b.stars - a.stars
    })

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
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1) }}
              placeholder="Find a repository..."
              aria-label="Filter repositories"
              className="h-10 w-full rounded-xl border border-border bg-background pr-3 pl-9 text-sm placeholder:text-muted sm:w-56"
            />
          </div>

          <select
            value={sortBy}
            onChange={(event) => { setSortBy(event.target.value); setPage(1) }}
            aria-label="Sort repositories"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-content"
          >
            <option value="stars">Most stars</option>
            <option value="forks">Most forks</option>
            <option value="updated">Recently updated</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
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
                  {repository.archived ? 'Archived' : repository.fork ? 'Fork' : 'Public'}
                </span>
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
              onClick={() => { setQuery(''); setPage(1) }}
              className="text-sm font-medium text-primary hover:underline"
            >
              Clear search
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
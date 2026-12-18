import { useState } from 'react'
import {
  BookOpen,
  GitFork,
  Search,
  Star,
  Clock3,
} from 'lucide-react'

import { repositories } from '../../data/mockAnalytics'

export default function RepositoryList() {
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState('stars')

  const filtered = repositories
    .filter((repository) => {
      const term = query.trim().toLowerCase()

      return (
        repository.name.toLowerCase().includes(term) ||
        repository.language.toLowerCase().includes(term) ||
        repository.description.toLowerCase().includes(term)
      )
    })
    .sort((a, b) => {
      if (sortBy === 'forks') return b.forks - a.forks
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      return b.stars - a.stars
    })

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col justify-between gap-5 p-5 sm:p-6 xl:flex-row xl:items-center">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Repository overview
          </h2>

          <p className="mt-1 text-sm text-muted">
            {filtered.length} of {repositories.length} featured repositories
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
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a repository..."
              aria-label="Filter repositories"
              className="h-10 w-full rounded-xl border border-border bg-background pr-3 pl-9 text-sm placeholder:text-muted sm:w-56"
            />
          </div>

          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            aria-label="Sort repositories"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-content"
          >
            <option value="stars">Most stars</option>
            <option value="forks">Most forks</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
      </div>

      <div className="divide-y divide-border border-t border-border">
        {filtered.map((repository) => (
          <article
            key={repository.name}
            className="flex flex-col gap-4 px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6 lg:flex-row lg:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <BookOpen size={17} className="text-muted" />

                <h3 className="break-all text-sm font-semibold text-primary">
                  {repository.name}
                </h3>

                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted">
                  Public
                </span>
              </div>

              <p className="mt-2 text-sm leading-5 text-muted">
                {repository.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-muted">
              <span className="flex items-center gap-2 lg:w-28">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: repository.color }}
                />
                {repository.language}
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
                {repository.updated}
              </span>
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <Search size={28} className="text-muted" />

            <p className="font-medium">No repositories found</p>

            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-sm font-medium text-primary hover:underline"
            >
              Clear search
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
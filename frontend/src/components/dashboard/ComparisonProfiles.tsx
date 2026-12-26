import { ExternalLink, UserRound, AlertCircle } from 'lucide-react'
import type { DeveloperProfile } from '../../types/github'
import BookmarkButton from '../ui/BookmarkButton'
import { sectionData, type ComparisonPair } from '../../utils/developerComparison'

const colors = ['bg-indigo-500', 'bg-teal-500']

export default function ComparisonProfiles({ pair, isSaved, onToggleSave, bookmarksDisabled }: {
  pair: ComparisonPair
  isSaved: (username: string) => boolean
  onToggleSave: (profile: DeveloperProfile) => void
  bookmarksDisabled: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {pair.map((side, index) => {
        const profile = sectionData(side.profile)
        const sources = [
          { label: 'Repositories', state: side.repositories },
          { label: 'Contributions', state: side.contributions },
          { label: 'Commit activity', state: side.commits },
        ]
        return (
          <article key={index} className="panel min-w-0 p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-muted">
              <span className={`size-2.5 rounded-full ${colors[index]}`} /> Developer {index === 0 ? 'A' : 'B'}
            </div>
            {profile ? (
              <div className="flex items-center gap-4">
                <img src={profile.avatarUrl} alt="" className="size-16 shrink-0 rounded-xl border border-border object-cover" />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-lg font-bold">{profile.name || profile.username}</h2>
                  <a href={`https://github.com/${encodeURIComponent(profile.username)}`} target="_blank" rel="noreferrer"
                    className="mt-1 inline-flex max-w-full items-center gap-1.5 break-all text-sm text-primary hover:underline">
                    @{profile.username} <ExternalLink size={13} className="shrink-0" />
                  </a>
                </div>
                <BookmarkButton username={profile.username} saved={isSaved(profile.username)} onToggle={() => onToggleSave(profile)} disabled={bookmarksDisabled} compact />
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-background p-4 text-muted"><UserRound size={30} /></div>
                <div className="min-w-0">
                  <h2 className="break-all font-semibold">@{side.username}</h2>
                  <p className="mt-1 text-xs text-muted">{side.profile.status === 'unavailable' ? side.profile.message : 'Loading profile…'}</p>
                </div>
              </div>
            )}
            {profile?.bio && <p className="mt-3 line-clamp-3 text-sm text-muted">{profile.bio}</p>}
            <div className="mt-4 space-y-2 border-t border-border pt-3">
              {sources.map(({ label, state }) => (
                <div key={label} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-xs">
                  <span className="font-medium text-muted">{label}</span>
                  {state.status === 'ready' ? <span className="text-positive">Loaded</span>
                    : state.status === 'unavailable' ? <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400"><AlertCircle size={12} />Unavailable</span>
                      : <span className="text-muted">{state.status === 'loading' ? 'Loading…' : 'Waiting'}</span>}
                  {state.status === 'unavailable' && profile && <p className="w-full text-muted">{state.message}</p>}
                </div>
              ))}
            </div>
          </article>
        )
      })}
    </div>
  )
}

import { Bookmark, BookmarkCheck } from 'lucide-react'

export default function BookmarkButton({ username, saved, onToggle, compact = false }: {
  username: string
  saved: boolean
  onToggle: () => void
  compact?: boolean
}) {
  const Icon = saved ? BookmarkCheck : Bookmark
  return (
    <button type="button" aria-pressed={saved} aria-label={saved ? `Remove @${username} from saved profiles` : `Save @${username}`}
      title={saved ? 'Remove bookmark' : 'Save profile'} onClick={onToggle}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition-colors ${saved ? 'border-primary/30 bg-primary-soft text-primary' : 'border-border bg-background text-muted hover:text-primary'}`}>
      <Icon size={17} />
      {!compact && (saved ? 'Saved' : 'Save')}
    </button>
  )
}

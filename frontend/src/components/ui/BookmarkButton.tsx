import { useLocale } from '../../i18n/useLocale'
import { Bookmark, BookmarkCheck } from 'lucide-react'

export default function BookmarkButton({ username, saved, onToggle, compact = false, disabled = false }: {
  username: string
  saved: boolean
  onToggle: () => void
  compact?: boolean
  disabled?: boolean
}) {
  const { t } = useLocale()
  const Icon = saved ? BookmarkCheck : Bookmark
  return (
    <button type="button" disabled={disabled} aria-pressed={saved} aria-label={saved ? t('Remove @{username} from saved profiles', { username }) : t('Save @{username}', { username })}
      title={saved ? t("Remove bookmark") : t("Save profile")} onClick={onToggle}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${saved ? 'border-primary/30 bg-primary-soft text-primary' : 'border-border bg-background text-muted hover:text-primary'}`}>
      <Icon size={17} />
      {!compact && (saved ? t("Saved") : t("Save"))}
    </button>
  )
}

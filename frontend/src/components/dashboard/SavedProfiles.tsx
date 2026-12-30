import { useLocale } from '../../i18n/useLocale'
import { useState } from 'react'
import { Bookmark, ExternalLink, GitCompare, Search, Trash2, UserRound } from 'lucide-react'
import {
  filterSavedProfiles, profileKey, resolveSavedSelection, SAVED_PROFILES_LIMIT,
  type SavedProfile, type SavedProfileSort,
} from '../../utils/savedProfiles'

export default function SavedProfiles({ profiles, onOpen, onRemove, onCompare, storageLabel, accountMode, ready, loading, onRefresh }: {
  profiles: SavedProfile[]
  storageLabel: string
  accountMode: boolean
  ready: boolean
  loading: boolean
  onRefresh: () => void
  onOpen: (username: string) => void
  onRemove: (username: string) => void
  onCompare: (names: [string, string]) => void
}) {
  const { t, known, number, date } = useLocale()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SavedProfileSort>('recent')
  const [selection, setSelection] = useState<string[]>([])
  const selected = resolveSavedSelection(profiles, selection)
  const selectedKeys = new Set(selected.map((profile) => profileKey(profile.username)))
  const visible = filterSavedProfiles(profiles, query, sort)

  function select(username: string) {
    const key = profileKey(username)
    if (selectedKeys.has(key)) setSelection([...selectedKeys].filter((item) => item !== key))
    else if (selectedKeys.size < 2) setSelection([...selectedKeys, key])
  }

  function remove(username: string) {
    setSelection([...selectedKeys].filter((key) => key !== profileKey(username)))
    onRemove(username)
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{t("Your bookmarks")}</h2>
            <p className="mt-1 text-sm text-muted">{t('{count} of {limit} saved profiles · {storage}', { count: number(profiles.length), limit: number(SAVED_PROFILES_LIMIT), storage: known(storageLabel) })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
          {accountMode && <button type="button" onClick={onRefresh} disabled={loading || (!ready && profiles.length > 0)} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold text-primary disabled:opacity-50">{t("Refresh bookmarks")}</button>}
          <button type="button" disabled={!ready || selected.length !== 2} onClick={() => onCompare([selected[0].username, selected[1].username])}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-40">
            <GitCompare size={17} /> {t('Compare selected ({count}/2)', { count: number(selected.length) })}
          </button>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="relative block">
            <Search size={17} className="absolute left-3 top-3.5 text-muted" />
            <input aria-label={t("Search saved profiles")} placeholder={t("Search by name or username…")} value={query} onChange={(event) => setQuery(event.target.value)}
              className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm" />
          </label>
          <select aria-label={t("Sort saved profiles")} value={sort} onChange={(event) => setSort(event.target.value as SavedProfileSort)}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="recent">{t("Recently saved")}</option>
            <option value="name">{t("Name A–Z")}</option>
            <option value="username">{t("Username A–Z")}</option>
          </select>
        </div>
        {selected.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            {selected.map((profile) => (
              <button key={profileKey(profile.username)} type="button" onClick={() => select(profile.username)}
                title={t("Deselect")} className="rounded-full border border-primary/30 bg-primary-soft px-3 py-1.5 text-primary">@{profile.username} ×</button>
            ))}
            <button type="button" onClick={() => setSelection([])} className="px-2 py-1 text-muted hover:text-primary">{t("Clear selection")}</button>
          </div>
        )}
      </section>
      {loading ? (
        <section className="panel p-8 text-center text-sm text-muted">{t("Loading saved profiles…")}</section>
      ) : !ready && profiles.length === 0 ? (
        <section className="panel p-8 text-center text-sm text-muted">{t("Saved profiles are unavailable. Refresh bookmarks to retry.")}</section>
      ) : profiles.length === 0 ? (
        <section className="panel flex min-h-60 flex-col items-center justify-center p-8 text-center">
          <Bookmark size={36} className="mb-4 text-primary" />
          <h2 className="text-lg font-semibold">{t("No saved profiles yet")}</h2>
          <p className="mt-2 max-w-md text-sm text-muted">{t("Search for a GitHub developer and select Save on their profile card. You can also bookmark developers while comparing them.")}</p>
        </section>
      ) : visible.length === 0 ? (
        <section className="panel p-8 text-center">
          <h2 className="font-semibold">{t("No matching bookmarks")}</h2>
          <button type="button" onClick={() => setQuery('')} className="mt-3 text-sm font-semibold text-primary hover:underline">{t("Clear search")}</button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((profile) => {
            const key = profileKey(profile.username)
            const checked = selectedKeys.has(key)
            return (
              <article key={key} className={`panel min-w-0 p-5 ${checked ? 'ring-2 ring-primary' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" className="size-14 shrink-0 rounded-xl border border-border object-cover" loading="lazy" />
                      : <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"><UserRound size={24} /></div>}
                    <div className="min-w-0">
                      <h3 className="break-words font-semibold">{profile.name}</h3>
                      <p className="mt-1 break-all text-xs text-muted">@{profile.username}</p>
                    </div>
                  </div>
                  <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
                    <input type="checkbox" checked={checked} disabled={!checked && selectedKeys.size >= 2}
                      aria-label={t('Select @{username} for comparison', { username: profile.username })} onChange={() => select(profile.username)} className="size-4 accent-indigo-600" />
                    {t("Compare")}
                  </label>
                </div>
                <p className="mt-3 text-xs text-muted">{t('Saved {date}', { date: date(profile.savedAt, { month: 'short', day: 'numeric', year: 'numeric' }) })}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <button type="button" onClick={() => onOpen(profile.username)} className="flex-1 rounded-lg bg-primary-soft px-3 py-2 text-sm font-semibold text-primary">{t("Open profile")}</button>
                  <a href={`https://github.com/${encodeURIComponent(profile.username)}`} target="_blank" rel="noreferrer"
                    aria-label={t('Open @{username} on GitHub', { username: profile.username })} title={t("View on GitHub")}
                    className="rounded-lg border border-border p-2 text-muted hover:text-primary"><ExternalLink size={16} /></a>
                  <button type="button" aria-label={t('Remove @{username}', { username: profile.username })} title={t("Remove bookmark")} disabled={!ready} onClick={() => remove(profile.username)}
                    className="rounded-lg border border-border p-2 text-muted hover:text-red-500"><Trash2 size={16} /></button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

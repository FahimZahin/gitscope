import { useLocale } from '../../i18n/useLocale'
import {
  Building2,
  CalendarDays,
  ExternalLink,
  MapPin,
} from 'lucide-react'

import type { DeveloperProfile } from '../../types/github'
import BookmarkButton from '../ui/BookmarkButton'
import ReportExport from '../ui/ReportExport'
import { profileReport } from '../../utils/analyticsReports'

interface ProfileCardProps {
  profile: DeveloperProfile
  saved: boolean
  onToggleSave: () => void
  bookmarksDisabled: boolean
}

export default function ProfileCard({ profile, saved, onToggleSave, bookmarksDisabled }: ProfileCardProps) {
  const { t, date } = useLocale()
  const joined = date(profile.createdAt, { month: 'long', year: 'numeric' })

  return (
    <section className="panel mb-6 overflow-hidden">
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <img
          src={profile.avatarUrl}
          alt={t('{username} GitHub avatar', { username: profile.username })}
          width={84}
          height={84}
          className="size-20 shrink-0 rounded-2xl border border-border object-cover shadow-sm"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="break-words text-xl font-bold tracking-tight">
              {profile.name || profile.username}
            </h2>

            <span className="break-all rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
              @{profile.username}
            </span>
          </div>

          {profile.bio && (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              {profile.bio}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            {profile.location && (
              <span className="flex items-center gap-1.5">
                <MapPin size={14} />
                {profile.location}
              </span>
            )}

            {profile.company && (
              <span className="flex items-center gap-1.5">
                <Building2 size={14} />
                {profile.company}
              </span>
            )}

            <span className="flex items-center gap-1.5">
              <CalendarDays size={14} />
              {t('Joined {date}', { date: joined })}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ReportExport create={() => profileReport(profile)} />
          <BookmarkButton username={profile.username} saved={saved} onToggle={onToggleSave} disabled={bookmarksDisabled} />
          <a
            href={`https://github.com/${encodeURIComponent(profile.username)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
          >
            {t("View GitHub")}
            <ExternalLink size={15} />
          </a>
        </div>
      </div>
    </section>
  )
}
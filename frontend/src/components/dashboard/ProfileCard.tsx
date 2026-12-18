import { ExternalLink, MapPin } from 'lucide-react'
import { profile } from '../../data/mockAnalytics'

export default function ProfileCard() {
  return (
    <section className="panel mb-6 overflow-hidden">
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-indigo-500 to-violet-700 text-xl font-bold text-white shadow-lg shadow-indigo-500/20">
          FZ
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight">
              {profile.name}
            </h2>

            <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
              @{profile.username}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted">
            <span>{profile.bio}</span>

            <span className="flex items-center gap-1.5">
              <MapPin size={14} />
              {profile.location}
            </span>
          </div>
        </div>

        <a
          href={profile.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
        >
          View GitHub
          <ExternalLink size={15} />
        </a>
      </div>
    </section>
  )
}
import {
  BookOpen,
  Users,
  UserPlus,
  FileCode2,
} from 'lucide-react'

import { motion, useReducedMotion } from 'motion/react'
import type { DeveloperProfile } from '../../types/github'

interface StatsGridProps {
  profile: DeveloperProfile
}

export default function StatsGrid({ profile }: StatsGridProps) {
  const reduceMotion = useReducedMotion()

  const statistics = [
    {
      label: 'Public repositories',
      value: profile.publicRepos,
      icon: BookOpen,
      description: 'Public GitHub projects',
      style: 'bg-indigo-500/10 text-indigo-500',
    },
    {
      label: 'Followers',
      value: profile.followers,
      icon: Users,
      description: 'Developer audience',
      style: 'bg-emerald-500/10 text-emerald-500',
    },
    {
      label: 'Following',
      value: profile.following,
      icon: UserPlus,
      description: 'Accounts followed',
      style: 'bg-violet-500/10 text-violet-500',
    },
    {
      label: 'Public gists',
      value: profile.publicGists,
      icon: FileCode2,
      description: 'Public code snippets',
      style: 'bg-amber-500/10 text-amber-500',
    },
  ]

  return (
    <section
      aria-label="Live developer statistics"
      className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {statistics.map((item, index) => {
        const Icon = item.icon

        return (
          <motion.article
            key={`${profile.username}-${item.label}`}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.06 }}
            className="panel p-5 transition-colors hover:border-indigo-500/50"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-muted">
                {item.label}
              </p>

              <div className={`rounded-xl p-2.5 ${item.style}`}>
                <Icon size={20} />
              </div>
            </div>

            <div className="mt-4 text-3xl font-bold tracking-tight">
              {item.value.toLocaleString('en-US')}
            </div>

            <div className="mt-3 text-xs text-muted">
              {item.description}
            </div>
          </motion.article>
        )
      })}
    </section>
  )
}
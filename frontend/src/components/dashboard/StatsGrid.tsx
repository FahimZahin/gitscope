import {
  BookOpen,
  Star,
  Users,
  GitCommitHorizontal,
  TrendingUp,
} from 'lucide-react'

import { motion, useReducedMotion } from 'motion/react'
import { profile } from '../../data/mockAnalytics'

const statistics = [
  {
    label: 'Repositories',
    value: profile.repositories,
    growth: '+12.5%',
    icon: BookOpen,
    style: 'bg-indigo-500/10 text-indigo-500',
  },
  {
    label: 'Total stars',
    value: profile.stars,
    growth: '+18.5%',
    icon: Star,
    style: 'bg-amber-500/10 text-amber-500',
  },
  {
    label: 'Followers',
    value: profile.followers,
    growth: '+8.9%',
    icon: Users,
    style: 'bg-emerald-500/10 text-emerald-500',
  },
  {
    label: 'Total commits',
    value: profile.commits,
    growth: '+24.2%',
    icon: GitCommitHorizontal,
    style: 'bg-violet-500/10 text-violet-500',
  },
]

export default function StatsGrid() {
  const reduceMotion = useReducedMotion()

  return (
    <section
      aria-label="Developer statistics"
      className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {statistics.map((item, index) => {
        const Icon = item.icon

        return (
          <motion.article
            key={item.label}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.06 }}
            className="panel p-5 transition-colors hover:border-indigo-500/50"
          >
            <div className="flex items-center justify-between">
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

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-positive">
                <TrendingUp size={14} />
                {item.growth}
              </span>

              <span className="text-xs text-muted">
                vs last month
              </span>
            </div>
          </motion.article>
        )
      })}
    </section>
  )
}
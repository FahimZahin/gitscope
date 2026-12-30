import { useLocale } from '../../i18n/useLocale'
import { useId, useState, type KeyboardEvent } from 'react'
import { CalendarDays, Flame, Activity, Trophy } from 'lucide-react'
import type { ContributionDay, ContributionCalendar } from '../../types/github'
import { buildContributionWeeks, summarizeContributions } from '../../utils/contributionAnalytics'

const levelClasses = [
  'bg-surface-hover border border-border',
  'bg-emerald-200 dark:bg-emerald-900',
  'bg-emerald-400 dark:bg-emerald-700',
  'bg-emerald-600 dark:bg-emerald-500',
  'bg-emerald-800 dark:bg-emerald-300',
]
const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export default function ContributionHeatmap({ calendar }: { calendar: ContributionCalendar }) {
  const { t, number, date } = useLocale()
  const dayDate = (value: string) => date(value, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  const id = useId()
  const weeks = buildContributionWeeks(calendar.days)
  const summary = summarizeContributions(calendar.days)
  const sorted = [...calendar.days].sort((a, b) => a.date.localeCompare(b.date))
  const [selected, setSelected] = useState(sorted[sorted.length - 1].date)
  const [hovered, setHovered] = useState<string | null>(null)
  const byDate = new Map(sorted.map((day) => [day.date, day]))
  const detail = byDate.get(hovered ?? selected)
  const cards = [
    { title: 'Contributions', value: summary.total, icon: Activity },
    { title: 'Active days', value: summary.activeDays, icon: CalendarDays },
    { title: 'Longest streak', value: summary.longestStreak, icon: Flame },
    { title: 'Best day', value: summary.bestDay?.count ?? 0, icon: Trophy },
  ] as const
  const gridStyle = { gridTemplateColumns: `repeat(${weeks.length}, 15px)`, gap: '3px' }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, day: ContributionDay) {
    const offsets: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }
    const offset = offsets[event.key]
    if (offset === undefined && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const target = event.key === 'Home' ? sorted[0].date
      : event.key === 'End' ? sorted[sorted.length - 1].date
        : new Date(Date.parse(day.date) + offset * 86_400_000).toISOString().slice(0, 10)
    if (byDate.has(target)) document.getElementById(`${id}-${target}`)?.focus()
  }

  return (
    <section className="space-y-4" aria-label={t("GitHub contribution analytics")}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ title, value, icon: Icon }) => (
          <article key={title} className="panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-muted">{t(title)}</h3>
              <Icon size={20} className="text-positive" />
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums">{number(value)}</p>
            <p className="mt-1 text-xs text-muted">
              {title === 'Longest streak' ? t('Consecutive active days') : title === 'Best day' && summary.bestDay ? dayDate(summary.bestDay.date) : t('Within returned calendar')}
            </p>
          </article>
        ))}
      </div>
      <section className="panel min-w-0 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("Contribution heatmap")}</h2>
            <p className="mt-1 text-sm text-muted">{dayDate(sorted[0].date)} – {dayDate(sorted[sorted.length - 1].date)}</p>
          </div>
          <span className="text-xs font-medium text-positive">{t("GitHub calendar")}</span>
        </div>
        <p className="mt-3 text-xs text-muted">{t("Select a day for its count. Use arrow keys to navigate between days.")}</p>
        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex w-max gap-3">
            <div className="flex flex-col gap-[3px] pt-[23px]" aria-hidden="true">
              {weekdayLabels.map((label, index) => <div key={label} className="flex h-[15px] items-center text-[10px] text-muted">{index % 2 === 1 ? t(label) : ''}</div>)}
            </div>
            <div>
              <div className="grid h-[23px] items-start" style={gridStyle} aria-hidden="true">
                {weeks.map((week, index) => {
                  const first = week.days.find((day) => day?.date.endsWith('-01'))
                  const nextMonthIsClose = index === 0 && weeks.slice(1, 3).some((next) =>
                    next.days.some((day) => day?.date.endsWith('-01')),
                  )
                  const labelDay = index === 0 && !nextMonthIsClose ? week.days.find(Boolean) : first
                  return (
                    <div key={week.date} className="whitespace-nowrap text-[10px] text-muted">
                      {labelDay && date(labelDay.date, { month: 'short', timeZone: 'UTC' })}
                    </div>
                  )
                })}
              </div>
              <div className="grid" style={gridStyle} onMouseLeave={() => setHovered(null)}>
                {weeks.map((week) => (
                  <div key={week.date} className="flex flex-col gap-[3px]">
                    {week.days.map((day, index) => day ? (
                      <button key={day.date} id={`${id}-${day.date}`} type="button"
                        aria-label={t('{date}: {count} contributions', { date: dayDate(day.date), count: number(day.count) })}
                        title={t('{date}: {count} contributions', { date: dayDate(day.date), count: number(day.count) })}
                        aria-pressed={selected === day.date}
                        tabIndex={selected === day.date ? 0 : -1}
                        onFocus={() => { setSelected(day.date); setHovered(null) }}
                        onMouseEnter={() => setHovered(day.date)}
                        onClick={() => setSelected(day.date)}
                        onKeyDown={(event) => navigate(event, day)}
                        className={`size-[15px] rounded-[3px] ${levelClasses[day.level]} ${selected === day.date ? 'ring-2 ring-primary ring-offset-1 ring-offset-surface' : ''}`}
                      />
                    ) : <span key={`blank-${index}`} className="size-[15px]" aria-hidden="true" />)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <p className="font-medium" aria-live="polite">{detail ? t('{date} — {count} contributions', { date: dayDate(detail.date), count: number(detail.count) }) : t('Select a day')}</p>
          <div className="flex items-center gap-1.5 text-muted">
            <span>{t("Less")}</span>
            {levelClasses.map((color, level) => <span key={level} className={`size-3.5 rounded-sm ${color}`} />)}
            <span>{t("More")}</span>
          </div>
        </div>
        <p className="mt-4 text-xs text-muted">{t("Counts may include different types of contributions and restricted activity visible to the authenticated account. They are not commit counts.")}</p>
      </section>
    </section>
  )
}

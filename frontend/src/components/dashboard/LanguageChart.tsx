import { useLocale } from '../../i18n/useLocale'
import {
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

import { useReducedMotion } from 'motion/react'
import type { DeveloperRepository } from '../../types/github'
import { summarizeLanguages } from '../../utils/repositoryAnalytics'

export default function LanguageChart({ repositories }: { repositories: DeveloperRepository[] }) {
  const { t, number } = useLocale()
  const reduceMotion = useReducedMotion()

  const languages = summarizeLanguages(repositories)
  const top = languages[0]
  const chartData = languages.map((language) => ({
    ...language,
    fill: language.color,
  }))

  return (
    <section className="panel min-w-0 p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">
        {t("Top languages")}
      </h2>

      <p className="mt-1 text-sm text-muted">
        {t("Primary language of loaded repositories (excluding unspecified)")}
      </p>

      {!top ? (
        <p className="py-12 text-center text-sm text-muted">{t("No language data available.")}</p>
      ) : (<>
      <div className="relative mt-3 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={88}
              paddingAngle={4}
              cornerRadius={5}
              stroke="none"
              isAnimationActive={!reduceMotion}
            />

            <Tooltip
              formatter={(value) => t('{count} repositories', { count: typeof value === 'number' ? number(value) : String(value) })}
              contentStyle={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '12px',
                color: 'var(--text)',
                fontSize: '13px',
              }}
              itemStyle={{ color: 'var(--text)' }}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold">{number(Math.round(top.percentage))}%</span>
          <span className="text-xs text-muted">{top.name}</span>
        </div>
      </div>

      <div className="mt-3 space-y-3.5">
        {languages.map((language) => (
          <div key={language.name} className="flex items-center gap-3">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: language.color }}
            />

            <span className="min-w-24 text-sm font-medium">
              {language.name}
            </span>

            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${language.percentage}%`,
                  backgroundColor: language.color,
                }}
              />
            </div>

            <span className="w-10 text-right text-sm font-semibold">
              {number(Math.round(language.percentage))}%
            </span>
          </div>
        ))}
      </div>
      </>)}
    </section>
  )
}
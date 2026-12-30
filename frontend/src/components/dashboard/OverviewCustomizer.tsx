import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useLocale } from '../../i18n/useLocale'
import type { MessageKey } from '../../i18n/messages'
import {
  defaultOverviewLayout, moveOverviewWidget, setOverviewWidgetVisible,
  type OverviewLayout, type WidgetId,
} from '../../utils/dashboardLayout'

const widgetNames: Record<WidgetId, MessageKey> = {
  profileStats: 'Profile statistics',
  contributions: 'Contribution heatmap',
  repositoryTotals: 'Repository totals',
  languages: 'Top languages',
  repositoryList: 'Repository overview',
}

export default function OverviewCustomizer({ layout, onChange, storageFailed }: {
  layout: OverviewLayout
  onChange: (layout: OverviewLayout) => void
  storageFailed: boolean
}) {
  const { t, number } = useLocale()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [announcement, setAnnouncement] = useState<{ widget: WidgetId; position: number } | null>(null)

  function move(widget: WidgetId, delta: -1 | 1) {
    const next = moveOverviewWidget(layout, widget, delta)
    if (next === layout) return
    onChange(next)
    setAnnouncement({ widget, position: next.widgets.findIndex(item => item.id === widget) + 1 })
  }

  function reset() {
    onChange(defaultOverviewLayout())
    setAnnouncement(null)
  }

  return <section className="panel mb-6 px-4 py-3 sm:px-5" aria-label={t('Dashboard customization')}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">{t('{count} of {total} widgets visible', { count: number(layout.widgets.filter(widget => widget.visible).length), total: number(layout.widgets.length) })}</p>
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={id}
        className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft">
        <SlidersHorizontal size={17} /> {open ? t('Done customizing') : t('Customize dashboard')}
      </button>
    </div>
    {storageFailed && <p role="alert" className="mt-2 text-xs text-amber-600 dark:text-amber-400">{t('Browser storage is unavailable. Layout changes apply only to this session.')}</p>}
    <div id={id} hidden={!open} className="mt-4 border-t border-border pt-4">
      <p className="mb-3 text-sm text-muted">{t('Choose which widgets appear and use the arrow buttons to change their order. Changes are saved in this browser.')}</p>
      <ol className="space-y-2">
        {layout.widgets.map((widget, index) => {
          const label = t(widgetNames[widget.id])
          return <li key={widget.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
            <label className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium">
              <input type="checkbox" checked={widget.visible} onChange={event => {
                onChange(setOverviewWidgetVisible(layout, widget.id, event.target.checked))
                setAnnouncement(null)
              }} className="size-4 shrink-0 accent-indigo-600" />
              <span className="min-w-0 break-words">{label}</span>
            </label>
            <div className="flex shrink-0 gap-1">
              <button type="button" aria-label={t('Move {widget} up', { widget: label })} title={t('Move {widget} up', { widget: label })}
                disabled={index === 0} onClick={() => move(widget.id, -1)}
                className="rounded-lg border border-border p-2 text-muted hover:text-primary disabled:opacity-30"><ArrowUp size={16} /></button>
              <button type="button" aria-label={t('Move {widget} down', { widget: label })} title={t('Move {widget} down', { widget: label })}
                disabled={index === layout.widgets.length - 1} onClick={() => move(widget.id, 1)}
                className="rounded-lg border border-border p-2 text-muted hover:text-primary disabled:opacity-30"><ArrowDown size={16} /></button>
            </div>
          </li>
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft">
          <RotateCcw size={16} /> {t('Restore default layout')}
        </button>
        <p role="status" className="text-xs text-muted">{announcement ? t('{widget} moved to position {position}.', { widget: t(widgetNames[announcement.widget]), position: number(announcement.position) }) : ''}</p>
      </div>
    </div>
  </section>
}

export const OVERVIEW_LAYOUT_KEY = 'gitscope-overview-layout'
export const WIDGET_IDS = ['profileStats', 'contributions', 'repositoryTotals', 'languages', 'repositoryList'] as const
export type WidgetId = typeof WIDGET_IDS[number]
export type OverviewWidget = { id: WidgetId; visible: boolean }
export type OverviewLayout = { version: 1; widgets: OverviewWidget[] }

export function defaultOverviewLayout(): OverviewLayout {
  return { version: 1, widgets: WIDGET_IDS.map(id => ({ id, visible: true })) }
}

function isWidgetId(value: unknown): value is WidgetId {
  return typeof value === 'string' && (WIDGET_IDS as readonly string[]).includes(value)
}

/** Reject malformed, duplicate and unexpected entries instead of rendering unknown widgets. */
export function normalizeOverviewLayout(value: unknown): OverviewLayout {
  if (!value || typeof value !== 'object') return defaultOverviewLayout()
  const candidate = value as Partial<OverviewLayout>
  if (candidate.version !== 1 || !Array.isArray(candidate.widgets) || candidate.widgets.length !== WIDGET_IDS.length) {
    return defaultOverviewLayout()
  }
  const seen = new Set<WidgetId>()
  const widgets: OverviewWidget[] = []
  for (const widget of candidate.widgets) {
    if (!widget || typeof widget !== 'object' || !isWidgetId(widget.id) ||
        typeof widget.visible !== 'boolean' || seen.has(widget.id)) return defaultOverviewLayout()
    seen.add(widget.id)
    widgets.push({ id: widget.id, visible: widget.visible })
  }
  return { version: 1, widgets }
}

export function readOverviewLayout(storage: Pick<Storage, 'getItem'>): OverviewLayout {
  try {
    const stored = storage.getItem(OVERVIEW_LAYOUT_KEY)
    return stored ? normalizeOverviewLayout(JSON.parse(stored)) : defaultOverviewLayout()
  } catch { return defaultOverviewLayout() }
}

export function persistOverviewLayout(storage: Pick<Storage, 'setItem'>, layout: OverviewLayout) {
  try {
    storage.setItem(OVERVIEW_LAYOUT_KEY, JSON.stringify(normalizeOverviewLayout(layout)))
    return true
  } catch { return false }
}

export function moveOverviewWidget(layout: OverviewLayout, id: WidgetId, delta: -1 | 1): OverviewLayout {
  const index = layout.widgets.findIndex(widget => widget.id === id)
  const target = index + delta
  if (index < 0 || (delta !== -1 && delta !== 1) || target < 0 || target >= layout.widgets.length) return layout
  const widgets = [...layout.widgets]
  ;[widgets[index], widgets[target]] = [widgets[target], widgets[index]]
  return { version: 1, widgets }
}

export function setOverviewWidgetVisible(layout: OverviewLayout, id: WidgetId, visible: boolean): OverviewLayout {
  const target = layout.widgets.find(widget => widget.id === id)
  if (!target || target.visible === visible) return layout
  return { version: 1, widgets: layout.widgets.map(widget => widget.id === id ? { id, visible } : widget) }
}

export function visibleOverviewWidgets(layout: OverviewLayout): WidgetId[] {
  return layout.widgets.filter(widget => widget.visible).map(widget => widget.id)
}

export function isRepositoryWidget(id: WidgetId) {
  return id === 'repositoryTotals' || id === 'languages' || id === 'repositoryList'
}

/** Only pair the language chart and repository list when they're adjacent in the visible order. */
export function pairRepositoryWidgets(ids: readonly WidgetId[]) {
  const languages = ids.indexOf('languages')
  const list = ids.indexOf('repositoryList')
  return languages >= 0 && list >= 0 && Math.abs(languages - list) === 1
}

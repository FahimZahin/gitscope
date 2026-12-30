import test from 'node:test'
import assert from 'node:assert/strict'
import {
  OVERVIEW_LAYOUT_KEY, WIDGET_IDS, defaultOverviewLayout, normalizeOverviewLayout,
  readOverviewLayout, persistOverviewLayout, moveOverviewWidget, setOverviewWidgetVisible,
  visibleOverviewWidgets, isRepositoryWidget, pairRepositoryWidgets,
} from '../src/utils/dashboardLayout.ts'

test('default layout is complete, independent and preserves the existing widget order', () => {
  const defaults = defaultOverviewLayout()
  assert.deepEqual(visibleOverviewWidgets(defaults), WIDGET_IDS)
  defaults.widgets[0].visible = false
  assert.deepEqual(visibleOverviewWidgets(defaultOverviewLayout()), WIDGET_IDS)
  assert.equal(pairRepositoryWidgets(WIDGET_IDS), true)
  assert.deepEqual(WIDGET_IDS.filter(isRepositoryWidget), ['repositoryTotals', 'languages', 'repositoryList'])
})

test('normalizes strictly and safely discards malformed stored preferences', () => {
  const defaults = defaultOverviewLayout()
  for (const invalid of [
    undefined, null, 'wrong', {}, { version: 2, widgets: defaults.widgets },
    { version: 1, widgets: null }, { version: 1, widgets: defaults.widgets.slice(1) },
    { version: 1, widgets: [null, ...defaults.widgets.slice(1)] },
    { version: 1, widgets: ['profileStats', ...defaults.widgets.slice(1)] },
    { version: 1, widgets: [{ id: '__proto__', visible: true }, ...defaults.widgets.slice(1)] },
    { version: 1, widgets: [{ id: 0, visible: true }, ...defaults.widgets.slice(1)] },
    { version: 1, widgets: [{ id: 'profileStats', visible: 'true' }, ...defaults.widgets.slice(1)] },
    { version: 1, widgets: [defaults.widgets[1], ...defaults.widgets.slice(1)] },
  ]) assert.deepEqual(normalizeOverviewLayout(invalid), defaultOverviewLayout())
  const valid = { version: 1, widgets: [...defaults.widgets].reverse().map(widget => ({ ...widget, visible: false, unexpected: 123 })) }
  const normalized = normalizeOverviewLayout(valid)
  assert.deepEqual(normalized.widgets.map(widget => widget.id), [...WIDGET_IDS].reverse())
  assert.deepEqual(visibleOverviewWidgets(normalized), [])
  assert.equal('unexpected' in normalized.widgets[0], false)
  assert.notEqual(normalized.widgets, valid.widgets)
})

test('moving widgets is bounded, immutable and retains visibility', () => {
  const layout = setOverviewWidgetVisible(defaultOverviewLayout(), 'languages', false)
  const moved = moveOverviewWidget(layout, 'languages', -1)
  assert.deepEqual(moved.widgets.map(widget => widget.id), ['profileStats', 'contributions', 'languages', 'repositoryTotals', 'repositoryList'])
  assert.equal(moved.widgets[2].visible, false)
  assert.equal(layout.widgets[3].id, 'languages')
  assert.deepEqual(moveOverviewWidget(moved, 'languages', 1), layout)
  assert.equal(moveOverviewWidget(layout, 'profileStats', -1), layout)
  assert.equal(moveOverviewWidget(layout, 'repositoryList', 1), layout)
  assert.equal(moveOverviewWidget(layout, 'unknown', 1), layout)
  assert.equal(moveOverviewWidget(layout, 'profileStats', 2), layout)
})

test('visibility changes do not mutate the order, and all widgets may be hidden', () => {
  const layout = defaultOverviewLayout()
  const next = WIDGET_IDS.reduce((current, id) => setOverviewWidgetVisible(current, id, false), layout)
  assert.deepEqual(next.widgets.map(widget => widget.id), WIDGET_IDS)
  assert.deepEqual(visibleOverviewWidgets(next), [])
  assert.deepEqual(visibleOverviewWidgets(layout), WIDGET_IDS)
  assert.equal(setOverviewWidgetVisible(next, 'languages', false), next)
  assert.equal(setOverviewWidgetVisible(next, 'unknown', true), next)
  assert.deepEqual(visibleOverviewWidgets(setOverviewWidgetVisible(next, 'languages', true)), ['languages'])
})

test('layout persistence uses a dedicated key and handles invalid JSON or unavailable storage', () => {
  const records = new Map([['gitscope-language', 'bn']])
  const storage = { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) }
  assert.deepEqual(readOverviewLayout(storage), defaultOverviewLayout())
  const layout = moveOverviewWidget(defaultOverviewLayout(), 'languages', -1)
  assert.equal(persistOverviewLayout(storage, layout), true)
  assert.equal(records.get('gitscope-language'), 'bn')
  assert.deepEqual(readOverviewLayout(storage), layout)
  records.set(OVERVIEW_LAYOUT_KEY, '{broken')
  assert.deepEqual(readOverviewLayout(storage), defaultOverviewLayout())
  const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
  assert.deepEqual(readOverviewLayout(blocked), defaultOverviewLayout())
  assert.equal(persistOverviewLayout(blocked, layout), false)
})

test('only adjacent visible repository list and language chart use the original paired layout', () => {
  assert.equal(pairRepositoryWidgets(['repositoryList', 'languages']), true)
  assert.equal(pairRepositoryWidgets(['languages', 'contributions', 'repositoryList']), false)
  assert.equal(pairRepositoryWidgets(['languages']), false)
  assert.equal(pairRepositoryWidgets(['repositoryList']), false)
  assert.equal(pairRepositoryWidgets([]), false)
})

import { test, expect } from './fixtures'

const widgetOrder = ['profileStats', 'contributions', 'repositoryTotals', 'languages', 'repositoryList']
const widgets = '[data-widget-id]'

test('reorders and hides widgets, persists the layout, and restores defaults', async ({ page, mockedApi }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Fixture Developer' })).toBeVisible()
  await expect(page.locator(widgets)).toHaveCount(5)
  const order = () => page.locator(widgets).evaluateAll(elements => elements.map(element => element.getAttribute('data-widget-id')))
  expect(await order()).toEqual(widgetOrder)
  const repositoryCalls = () => mockedApi.calls.filter(path => path.endsWith('/repositories')).length
  const initialCalls = repositoryCalls()
  await page.getByRole('button', { name: 'Customize dashboard' }).click()
  const move = page.getByRole('button', { name: 'Move Top languages up' })
  await move.click()
  await move.click()
  await expect.poll(order).toEqual(['profileStats', 'languages', 'contributions', 'repositoryTotals', 'repositoryList'])
  await page.getByRole('checkbox', { name: 'Contribution heatmap', exact: true }).uncheck()
  await page.getByRole('checkbox', { name: 'Repository overview', exact: true }).uncheck()
  await expect(page.locator(widgets)).toHaveCount(3)
  expect(await order()).toEqual(['profileStats', 'languages', 'repositoryTotals'])
  expect(repositoryCalls()).toBe(initialCalls)
  await page.getByRole('button', { name: 'Done customizing' }).click()
  await page.reload()
  await expect(page.locator(widgets)).toHaveCount(3)
  expect(await order()).toEqual(['profileStats', 'languages', 'repositoryTotals'])
  await page.getByRole('button', { name: 'Customize dashboard' }).click()
  await expect(page.getByRole('checkbox', { name: 'Contribution heatmap', exact: true })).not.toBeChecked()
  await page.getByRole('button', { name: 'Restore default layout' }).click()
  await expect(page.locator(widgets)).toHaveCount(5)
  expect(await order()).toEqual(widgetOrder)
})

test('hidden widgets skip analytics requests, but standalone repository navigation still works', async ({ page, mockedApi }) => {
  await page.addInitScript(ids => {
    localStorage.setItem('gitscope-overview-layout', JSON.stringify({
      version: 1, widgets: ids.map(id => ({ id, visible: id === 'profileStats' })),
    }))
  }, widgetOrder)
  await page.goto('/')
  await expect(page.locator(widgets)).toHaveCount(1)
  const analyticsCalls = () => mockedApi.calls.filter(path => path.endsWith('/repositories') || path.endsWith('/contributions'))
  expect(analyticsCalls()).toEqual([])
  await page.getByRole('button', { name: 'Customize dashboard' }).click()
  await page.getByRole('checkbox', { name: 'Top languages', exact: true }).check()
  await expect(page.getByRole('heading', { name: 'Top languages', exact: true })).toBeVisible()
  const initialCalls = analyticsCalls().length
  expect(initialCalls).toBeGreaterThan(0)
  await page.getByRole('checkbox', { name: 'Repository totals', exact: true }).check()
  await expect(page.getByText('Total stars', { exact: true })).toBeVisible()
  expect(analyticsCalls()).toHaveLength(initialCalls)
  await page.getByRole('checkbox', { name: 'Top languages', exact: true }).uncheck()
  await page.getByRole('checkbox', { name: 'Repository totals', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Repositories', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Repository overview', exact: true })).toBeVisible()
  expect(analyticsCalls().some(path => path.endsWith('/contributions'))).toBe(false)
})

test('Bangla mobile layout remains accessible and all-hidden state can be restored', async ({ page, mockedApi }) => {
  await page.addInitScript(ids => {
    localStorage.setItem('gitscope-language', 'bn')
    localStorage.setItem('gitscope-overview-layout', JSON.stringify({
      version: 1, widgets: ids.map(id => ({ id, visible: false })),
    }))
  }, widgetOrder)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'কোনো বিশ্লেষণ উইজেট দৃশ্যমান নয়' })).toBeVisible()
  expect(mockedApi.calls.some(path => path.endsWith('/repositories') || path.endsWith('/contributions'))).toBe(false)
  await page.getByRole('button', { name: 'ড্যাশবোর্ড সাজান' }).click()
  const move = page.getByRole('button', { name: 'প্রোফাইলের পরিসংখ্যান নিচে নিন' })
  await move.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'প্রোফাইলের পরিসংখ্যান এখন ২ নম্বর অবস্থানে।' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'সাজানো শেষ' }).click()
  await page.getByRole('button', { name: 'ডিফল্ট বিন্যাস ফিরিয়ে আনুন' }).click()
  await expect(page.locator(widgets)).toHaveCount(5)
})

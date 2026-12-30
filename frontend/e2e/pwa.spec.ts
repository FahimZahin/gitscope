import { test, expect } from './fixtures'

test('installs the offline fallback without caching dashboard or API responses', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Fixture Developer' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const keys = await page.evaluate(async () => {
    const names = await caches.keys()
    return Promise.all(names.map(async name => ({
      name, paths: (await (await caches.open(name)).keys()).map(key => new URL(key.url).pathname),
    })))
  })
  expect(keys).toEqual([{ name: 'gitscope-offline-v1', paths: ['/offline.html'] }])
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByText('Offline fallback: Ready.', { exact: false })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('You are offline. Live analytics and account actions need a connection.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible()
  await expect(page.getByText('Fixture Developer')).toHaveCount(0)
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Fixture Developer' })).toBeVisible()
})

test('install button handles the browser prompt once and reports dismissal', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.defineProperties(event, {
      prompt: { value: () => Promise.resolve() },
      userChoice: { value: Promise.resolve({ outcome: 'dismissed' }) },
    })
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: 'Install app', exact: true }).click()
  await expect(page.getByText('Installation dismissed. You can use the browser menu.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Install app', exact: true })).toHaveCount(0)
})

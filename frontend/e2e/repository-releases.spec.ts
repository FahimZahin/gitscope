import { test, expect } from './fixtures'
import { readFile } from 'node:fs/promises'

test('loads releases only on demand, filters versions and exports the loaded sample', async ({page,mockedApi}) => {
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-api'}).click()
  const dialog = page.getByRole('dialog')
  expect(mockedApi.calls.filter(path=>path.endsWith('/releases'))).toHaveLength(0)
  await dialog.getByRole('button',{name:'Load releases'}).click()
  await expect(dialog.getByText('Release candidate',{exact:true})).toBeVisible()
  await expect(dialog.getByText('Older release records exist.')).toBeVisible()
  expect(mockedApi.calls.filter(path=>path.endsWith('/releases'))).toHaveLength(1)
  await dialog.getByRole('combobox',{name:'Filter release type'}).selectOption('stable')
  await expect(dialog.getByText('Release candidate',{exact:true})).toHaveCount(0)
  await expect(dialog.getByText('First release',{exact:true})).toBeVisible()
  await expect(dialog.getByRole('link',{name:'View release v1.0.0 on GitHub'})).toHaveAttribute('href','https://github.com/FahimZahin/sample-api/releases/tag/v1.0.0')
  const [download] = await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'CSV',exact:true}).last().click()])
  expect(download.suggestedFilename()).toMatch(/sample-api-releases-.*\.csv$/)
  expect(await readFile((await download.path())!,'utf8')).toContain('v2.0.0-rc')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
})

test('honors the GitHub cooldown without affecting commit loading', async ({page,mockedApi}) => {
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-ui'}).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button',{name:'Load releases'}).click()
  await expect(dialog.getByRole('alert')).toContainText('GitHub request limit reached')
  await expect(dialog.getByRole('button',{name:'Try again'})).toBeDisabled()
  await expect(dialog.getByRole('button',{name:'Load commit history'})).toBeEnabled()
  expect(mockedApi.calls.filter(path=>path.endsWith('/releases'))).toHaveLength(1)
})

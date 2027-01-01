import { test, expect } from './fixtures'
import { readFile } from 'node:fs/promises'

test('loads work on demand, separates counts from sample and exports all items',async({page,mockedApi})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-api'}).click()
  const dialog=page.getByRole('dialog')
  expect(mockedApi.calls.filter(path=>path.endsWith('/work'))).toHaveLength(0)
  await dialog.getByRole('button',{name:'Load issue and PR analytics'}).click()
  await expect(dialog.getByText('Fix bug',{exact:true})).toBeVisible()
  await expect(dialog.getByText('75%',{exact:true})).toBeVisible()
  await expect(dialog.getByText('1 issues and 1 pull requests loaded (up to 20 each).')).toBeVisible()
  expect(mockedApi.calls.filter(path=>path.endsWith('/work'))).toHaveLength(1)
  await dialog.getByRole('combobox',{name:'Filter work type'}).selectOption('PULL')
  await expect(dialog.getByText('Fix bug',{exact:true})).toHaveCount(0)
  await expect(dialog.getByText('Ship feature',{exact:true})).toBeVisible()
  await expect(dialog.getByRole('link',{name:'View item 2 on GitHub'})).toHaveAttribute('href','https://github.com/FahimZahin/sample-api/pull/2')
  const [download]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'CSV',exact:true}).last().click()])
  expect(download.suggestedFilename()).toMatch(/sample-api-work-.*\.csv$/)
  expect(await readFile((await download.path())!,'utf8')).toContain('Fix bug')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
})

test('rate-limit cooldown is isolated to work panel',async({page,mockedApi})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-ui'}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('button',{name:'Load issue and PR analytics'}).click()
  await expect(dialog.getByRole('alert')).toContainText('GitHub request limit reached')
  await expect(dialog.getByRole('button',{name:'Try again'})).toBeDisabled()
  await expect(dialog.getByRole('button',{name:'Load releases'})).toBeEnabled()
  expect(mockedApi.calls.filter(path=>path.endsWith('/work'))).toHaveLength(1)
})

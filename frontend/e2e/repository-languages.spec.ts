import {test,expect} from './fixtures'
import {readFile} from 'node:fs/promises'

test('loads actual language bytes on demand, filters without changing shares and exports all rows',async({page,mockedApi})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-api'}).click()
  const panel=page.getByRole('region',{name:'Repository language composition'})
  expect(mockedApi.calls.filter(path=>path.endsWith('/languages'))).toHaveLength(0)
  await panel.getByRole('button',{name:'Load language composition'}).click()
  await expect(panel.getByText('750 bytes · 75%')).toBeVisible()
  await expect(panel.getByText('250 bytes · 25%')).toBeVisible()
  await panel.getByRole('searchbox',{name:'Search languages'}).fill('CSS')
  await expect(panel.getByText('750 bytes · 75%')).toHaveCount(0)
  await expect(panel.getByText('250 bytes · 25%')).toBeVisible()
  const [download]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'CSV'}).click()])
  expect(download.suggestedFilename()).toMatch(/sample-api-languages-.*\.csv$/)
  expect(await readFile((await download.path())!,'utf8')).toContain('Java')
  expect(mockedApi.calls.filter(path=>path.endsWith('/languages'))).toHaveLength(1)
})

test('language analytics respects cooldown independently of other panels',async({page,mockedApi})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Analyze sample-ui'}).click()
  const panel=page.getByRole('region',{name:'Repository language composition'})
  await panel.getByRole('button',{name:'Load language composition'}).click()
  await expect(panel.getByRole('alert')).toContainText('GitHub request limit reached')
  await expect(panel.getByRole('button',{name:'Try again'})).toBeDisabled()
  await expect(page.getByRole('dialog').getByRole('button',{name:'Load releases'})).toBeEnabled()
  expect(mockedApi.calls.filter(path=>path.endsWith('/languages'))).toHaveLength(1)
})

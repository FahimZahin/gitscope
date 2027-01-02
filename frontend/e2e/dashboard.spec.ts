import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', {name:'Fixture Developer'})).toBeVisible()
})

test('search validates input, switches profiles and handles a missing developer', async ({page,mockedApi}) => {
  const input = page.getByRole('textbox',{name:'GitHub username'})
  await input.fill('bad/user')
  await input.press('Enter')
  await expect(page.getByText('Enter a valid GitHub username.')).toBeVisible()
  expect(mockedApi.calls.some(path=>path.includes('bad'))).toBe(false)
  await input.fill('second-user')
  await input.press('Enter')
  await expect(page.getByRole('heading',{name:'Second Developer'})).toBeVisible()
  await input.fill('missing-user')
  await input.press('Enter')
  await expect(page.getByRole('heading',{name:'Developer not found'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Try again'})).toBeEnabled()
})

test('disables retries during a GitHub rate-limit cooldown', async ({page}) => {
  const input = page.getByRole('textbox',{name:'GitHub username'})
  await input.fill('limited-user')
  await input.press('Enter')
  await expect(page.getByRole('heading',{name:'GitHub request limit reached'})).toBeVisible()
  await expect(page.getByLabel('Retry countdown')).toBeVisible()
  await expect(page.getByRole('button',{name:'Try again'})).toBeDisabled()
})

test('persists anonymous bookmarks through reload and removes them', async ({page}) => {
  await page.getByRole('button',{name:'Save @FahimZahin',exact:true}).click()
  await page.getByRole('button',{name:'Saved profiles',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Fixture Developer'})).toBeVisible()
  await page.reload()
  await page.getByRole('button',{name:'Saved profiles',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Fixture Developer'})).toBeVisible()
  await page.getByRole('button',{name:'Remove @FahimZahin',exact:true}).click()
  await expect(page.getByRole('heading',{name:'No saved profiles yet'})).toBeVisible()
})

test('customizes and downloads a standalone portfolio', async ({page}) => {
  await page.getByRole('button',{name:'Portfolio',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Portfolio builder'})).toBeVisible()
  await page.getByLabel('Display title').fill('QA Portfolio')
  await page.getByRole('combobox',{name:'Portfolio theme',exact:true}).selectOption('teal')
  await page.getByRole('checkbox',{name:/sample-ui/}).uncheck()
  await expect(page.getByRole('heading',{name:'QA Portfolio'})).toBeVisible()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button',{name:'HTML',exact:true}).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('gitscope-fahimzahin-portfolio.html')
  expect(await download.failure()).toBeNull()
  const content = await readFile(await download.path(), 'utf8')
  expect(content).toContain('QA Portfolio')
  expect(content).toContain('https://github.com/FahimZahin/sample-api')
  expect(content).not.toContain('https://github.com/FahimZahin/sample-ui')
  expect(content).toContain('Content-Security-Policy')
  const pdfDownloading = page.waitForEvent('download')
  await page.getByRole('button',{name:'PDF summary',exact:true}).click()
  const pdfDownload = await pdfDownloading
  expect(pdfDownload.suggestedFilename()).toMatch(/^gitscope-fahimzahin-portfolio-\d{4}-\d{2}-\d{2}\.pdf$/)
  expect(await pdfDownload.failure()).toBeNull()
  const pdf = await readFile(await pdfDownload.path(), 'ascii')
  expect(pdf).toContain('%PDF-1.4')
  expect(pdf).toContain('/MediaBox [0 0 595 842]')
  expect(pdf).toContain('/BaseFont /Helvetica-Bold')
  expect(pdf).toContain('QA Portfolio')
  expect(pdf).toContain('/URI (https://github.com/FahimZahin/sample-api)')
  expect(pdf).not.toContain('/URI (https://github.com/FahimZahin/sample-ui)')
})

test('keyboard-accessible controls and semantic accessibility smoke check', async ({page}) => {
  await page.getByRole('button',{name:'Portfolio',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Portfolio builder'})).toBeVisible()
  const theme = page.getByRole('button',{name:'Switch to light mode'})
  await theme.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button',{name:'Switch to dark mode'})).toBeVisible()
  await expect(page.getByRole('navigation',{name:'Dashboard navigation'})).toBeVisible()
  await expect(page.getByRole('main')).toBeVisible()
  const scan = await new AxeBuilder({page}).withRules([
    'button-name','link-name','label','image-alt','html-has-lang','document-title',
    'landmark-one-main','aria-valid-attr','aria-valid-attr-value','aria-allowed-attr',
    'select-name','duplicate-id-aria',
  ]).analyze()
  expect(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([])
})

test('mobile navigation opens, closes and selects a dashboard page', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  const menu = page.getByRole('button',{name:'Open menu'})
  await expect(menu).toHaveAttribute('aria-expanded','false')
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded','true')
  await page.keyboard.press('Escape')
  await expect(menu).toHaveAttribute('aria-expanded','false')
  await menu.click()
  await page.getByRole('button',{name:'Portfolio',exact:true}).click()
  await expect(menu).toHaveAttribute('aria-expanded','false')
  await expect(page.getByRole('heading',{name:'Portfolio builder'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('ranks a selected group with tied values and exports a CSV', async ({page,mockedApi}) => {
  await page.getByRole('button',{name:'Leaderboard',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Build a leaderboard'})).toBeVisible()
  const input=page.getByRole('textbox',{name:'GitHub username',exact:true}).last()
  await input.fill('second-user')
  await page.getByRole('button',{name:'Add developer'}).click()
  await page.getByRole('button',{name:'Rank developers'}).click()
  await expect(page.getByText(/2 of 2 ranked/)).toBeVisible()
  await expect(page.getByLabel('Rank 1',{exact:true})).toHaveCount(2)
  const downloadPromise=page.waitForEvent('download')
  await page.getByRole('button',{name:'CSV',exact:true}).click()
  const download=await downloadPromise
  expect(download.suggestedFilename()).toMatch(/gitscope-leaderboard-followers-.*\.csv/)
  const csv=await readFile(await download.path(),'utf8')
  expect(csv).toContain('FahimZahin')
  expect(csv).toContain('second-user')
  expect(mockedApi.calls.some(path=>path.endsWith('/second-user/repositories'))).toBe(false)
})

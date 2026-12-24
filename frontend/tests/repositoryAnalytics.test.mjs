import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeLanguages, languageColor } from '../src/utils/repositoryAnalytics.ts'

test('summarizes primary languages and excludes unspecified languages', () => {
  const result = summarizeLanguages([
    { language: 'Java' },
    { language: 'TypeScript' },
    { language: 'Java' },
    { language: null },
  ])
  assert.deepEqual(result.map(({ name, value }) => [name, value]), [['Java', 2], ['TypeScript', 1]])
  assert.ok(Math.abs(result[0].percentage - 200 / 3) < 1e-9)
  assert.equal(result[0].color, languageColor('Java'))
})

test('handles zero repositories or no classified languages', () => {
  assert.deepEqual(summarizeLanguages([]), [])
  assert.deepEqual(summarizeLanguages([{ language: null }]), [])
})

test('sorts tied languages consistently', () => {
  assert.deepEqual(summarizeLanguages([{ language: 'Python' }, { language: 'Java' }]).map((item) => item.name), ['Java', 'Python'])
})

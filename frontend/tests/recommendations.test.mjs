import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRecommendations, isRecommendationFacts, isRecommendationSnapshot, isAiRecommendation } from '../src/utils/recommendations.ts'
import { recommendationsReport } from '../src/utils/analyticsReports.ts'
import { createCsv, createPdf } from '../src/utils/reportExport.ts'
const facts = { loaded: 8, truncated: false, original: 6, archived: 2, reviewable: 4, inactive: 1, unknownPush: 1, missingDescriptions: 2, knownBacklogs: 3, openItems: 10 }
test('validates bounded aggregate metrics and rejects inconsistent coverage', () => {
  assert.ok(isRecommendationFacts(facts))
  for (const invalid of [{ ...facts, loaded: 301 }, { ...facts, inactive: 4 }, { ...facts, reviewable: 7 }, { ...facts, knownBacklogs: 0 }, { ...facts, openItems: -1 }]) assert.equal(isRecommendationFacts(invalid), false)
  assert.ok(isRecommendationSnapshot({ facts, aiAvailable:false }))
  assert.equal(isRecommendationSnapshot({ facts, aiAvailable:'yes' }), false)
})
test('generates grounded advice with open-work, inactivity, missing descriptions and unknown coverage', () => {
  const rows = buildRecommendations(facts)
  assert.equal(rows.length, 4)
  assert.match(rows[0].evidence, /10 open issues and pull requests/)
  assert.match(rows[1].evidence, /90\+ days/)
  assert.match(rows[3].action, /Unknown is not zero/)
})
test('handles an empty or healthy portfolio without fabricating activity', () => {
  const empty = Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, typeof value === 'number' ? 0 : value]))
  assert.ok(isRecommendationFacts(empty))
  assert.match(buildRecommendations(empty)[0].evidence, /No public repositories/)
  const clean = { ...facts, inactive:0, unknownPush:0, missingDescriptions:0, knownBacklogs:4, openItems:0 }
  assert.match(buildRecommendations(clean)[0].evidence, /No specific maintenance flags/)
})
test('validates AI response and labels it separately in PDF and CSV including long text', () => {
  const advice = 'Review documentation and prioritise meaningful fixes. '.repeat(50)
  assert.ok(isAiRecommendation({ facts, advice }))
  assert.equal(isAiRecommendation({ facts, advice:' ' }), false)
  assert.equal(isAiRecommendation({ facts, advice:'x'.repeat(3001) }), false)
  const base = recommendationsReport('example', facts, buildRecommendations(facts), null)
  assert.equal(base.rows.length, 4)
  const report = recommendationsReport('example', facts, buildRecommendations(facts), advice)
  assert.match(createCsv(report), /AI-generated advice/)
  assert.ok(createPdf(report).length > 100)
})

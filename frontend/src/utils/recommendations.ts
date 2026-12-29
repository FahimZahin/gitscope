import type { RecommendationFacts, RecommendationSnapshot, AiRecommendation } from '../types/github'

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object'
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function isRecommendationFacts(value: unknown): value is RecommendationFacts {
  if (!object(value) || typeof value.truncated !== 'boolean') return false
  const { loaded, original, archived, reviewable, inactive, unknownPush, missingDescriptions, knownBacklogs, openItems } = value
  return count(loaded) && loaded <= 300 && count(original) && original <= loaded && count(archived) && archived <= loaded
    && count(reviewable) && reviewable <= original && reviewable <= loaded - archived
    && count(inactive) && count(unknownPush) && inactive + unknownPush <= reviewable
    && count(missingDescriptions) && missingDescriptions <= reviewable
    && count(knownBacklogs) && knownBacklogs <= reviewable && count(openItems) && (knownBacklogs > 0 || openItems === 0)
}
export const isRecommendationSnapshot = (value: unknown): value is RecommendationSnapshot =>
  object(value) && typeof value.aiAvailable === 'boolean' && isRecommendationFacts(value.facts)
export const isAiRecommendation = (value: unknown): value is AiRecommendation =>
  object(value) && isRecommendationFacts(value.facts) && typeof value.advice === 'string' && value.advice.trim().length > 0 && value.advice.length <= 3000

export type Recommendation = { title: string; evidence: string; action: string }

export function buildRecommendations(facts: RecommendationFacts): Recommendation[] {
  if (!facts.reviewable) return [{
    title: 'Establish a maintenance baseline',
    evidence: facts.loaded === 0 ? 'No public repositories loaded.' : 'No non-archived original repositories in the loaded sample.',
    action: 'Review an existing project or plan a useful new one if it serves your goals. Archived or forked repositories are not necessarily a concern.',
  }]
  const rows: Recommendation[] = []
  if (facts.openItems > 0) rows.push({
    title: 'Review open work',
    evidence: facts.openItems + ' open issues and pull requests across ' + facts.knownBacklogs + ' repositories with reported counts.',
    action: 'Triage open work, clarify priorities, and close resolved items. Avoid closing valid reports just to reduce counts.',
  })
  if (facts.inactive > 0) rows.push({
    title: 'Check maintenance needs',
    evidence: facts.inactive + ' non-archived original repositories have not been pushed in 90+ days.',
    action: 'Check whether these projects need maintenance. Document stable projects or archive finished work when appropriate.',
  })
  if (facts.missingDescriptions > 0) rows.push({
    title: 'Clarify project purpose',
    evidence: facts.missingDescriptions + ' non-archived original repositories lack a description.',
    action: 'Write short descriptions explaining each project’s purpose and audience. Add setup guidance where it is useful.',
  })
  if (facts.unknownPush > 0 || facts.knownBacklogs < facts.reviewable) rows.push({
    title: 'Verify missing metadata',
    evidence: facts.unknownPush + ' unknown push dates; ' + (facts.reviewable - facts.knownBacklogs) + ' unknown backlog counts.',
    action: 'Check missing values on GitHub before drawing conclusions. Unknown is not zero.',
  })
  if (!rows.length) rows.push({
    title: 'Maintain useful projects',
    evidence: 'No specific maintenance flags in the loaded metadata.',
    action: 'Consider tests, documentation, dependency updates and meaningful features based on actual project needs. Metadata alone cannot verify quality.',
  })
  return rows
}

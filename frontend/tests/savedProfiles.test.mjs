import test from 'node:test'
import assert from 'node:assert/strict'
import { isValidUsername } from '../src/utils/githubUsername.ts'
import {
  SAVED_PROFILES_KEY, SAVED_PROFILES_LIMIT, createSavedProfile, parseSavedProfiles,
  readSavedProfiles, writeSavedProfiles, isProfileSaved, removeSavedProfile,
  toggleSavedProfile, filterSavedProfiles, resolveSavedSelection,
} from '../src/utils/savedProfiles.ts'

const now = new Date('2026-12-26T00:00:00Z')
const later = new Date('2026-12-26T01:00:00Z')
const profile = (username, name = username) => ({ username, name, avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4' })
const bookmark = (username, name = username, date = now) => createSavedProfile(profile(username, name), date)

test('central username validator matches the existing GitHub rules', () => {
  for (const value of ['Alice', 'a-b', 'a'.repeat(39)]) assert.equal(isValidUsername(value), true)
  for (const value of ['', '-a', 'a-', 'a--b', 'a b', 'a'.repeat(40)]) assert.equal(isValidUsername(value), false)
})

test('creates a minimal profile snapshot and rejects unsafe avatar addresses', () => {
  assert.deepEqual(createSavedProfile({ ...profile('Alice', ' Alice '), followers: 99, token: 'not saved' }, now),
    { username: 'Alice', name: 'Alice', avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4', savedAt: now.toISOString() })
  assert.equal(createSavedProfile(profile('bad--name'), now), null)
  assert.equal(createSavedProfile({ ...profile('Alice'), avatarUrl: 'https://example.com/avatar.png' }, now).avatarUrl, null)
  assert.equal(createSavedProfile({ ...profile('Alice'), avatarUrl: 'http://avatars.githubusercontent.com/u/1' }, now).avatarUrl, null)
  assert.equal(createSavedProfile({ ...profile('Alice'), avatarUrl: 'https://user:pass@avatars.githubusercontent.com/u/1' }, now).avatarUrl, null)
  assert.equal(createSavedProfile({ ...profile('Alice'), avatarUrl: 'https://avatars.githubusercontent.com:444/u/1' }, now).avatarUrl, null)
})

test('bookmarks toggle and remove case-insensitively without mutating the original list', () => {
  const original = [bookmark('Alice')]
  const added = toggleSavedProfile(original, profile('Bob'), later)
  assert.equal(added.error, null)
  assert.equal(original.length, 1)
  assert.deepEqual(added.profiles.map((item) => item.username), ['Bob', 'Alice'])
  assert.equal(isProfileSaved(added.profiles, 'ALICE'), true)
  assert.deepEqual(toggleSavedProfile(added.profiles, profile(' alice '), later).profiles.map((item) => item.username), ['Bob'])
  assert.deepEqual(removeSavedProfile(added.profiles, 'BOB'), original)
})

test('prevents excess bookmarks without silently evicting existing profiles', () => {
  const profiles = Array.from({ length: SAVED_PROFILES_LIMIT }, (_, i) => bookmark(`user-${i}`))
  const result = toggleSavedProfile(profiles, profile('another'), now)
  assert.equal(result.profiles, profiles)
  assert.match(result.error, /100/)
  assert.equal(toggleSavedProfile(profiles, profile('USER-0'), now).profiles.length, 99)
})

test('stored lists recover valid records, keep latest duplicate and discard invalid entries', () => {
  const raw = JSON.stringify([bookmark('Alice', 'Old'), bookmark('ALICE', 'New', later),
    { username: 'bad--name', savedAt: now.toISOString() }, { username: 'bob', savedAt: 'invalid' }])
  const parsed = parseSavedProfiles(raw)
  assert.equal(parsed.profiles.length, 1)
  assert.equal(parsed.profiles[0].name, 'New')
  assert.ok(parsed.warning)
  assert.deepEqual(parseSavedProfiles(null), { profiles: [], warning: null })
  assert.ok(parseSavedProfiles('{malformed').warning)
  assert.ok(parseSavedProfiles('{}').warning)
})

test('writes and reads bookmarks through storage and reports unavailable storage', () => {
  const map = new Map()
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }
  const profiles = [bookmark('Alice')]
  assert.equal(writeSavedProfiles(storage, profiles), true)
  assert.ok(map.has(SAVED_PROFILES_KEY))
  assert.deepEqual(readSavedProfiles(storage), { profiles, warning: null })
  assert.equal(writeSavedProfiles(null, profiles), false)
  assert.ok(readSavedProfiles(null).warning)
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('quota') } }
  assert.equal(writeSavedProfiles(blocked, profiles), false)
  assert.ok(readSavedProfiles(blocked).warning)
})

test('filters and sorts both names and usernames without modifying saved entries', () => {
  const entries = [bookmark('alice', 'Zeta', now), bookmark('bob', 'Alpha', later), bookmark('charlie', 'Alice Cooper', now)]
  assert.deepEqual(filterSavedProfiles(entries, 'ALICE', 'name').map((p) => p.username), ['charlie', 'alice'])
  assert.deepEqual(filterSavedProfiles(entries, '', 'recent').map((p) => p.username), ['bob', 'alice', 'charlie'])
  assert.deepEqual(filterSavedProfiles(entries, '', 'username').map((p) => p.username), ['alice', 'bob', 'charlie'])
  assert.deepEqual(entries.map((p) => p.username), ['alice', 'bob', 'charlie'])
})

test('comparison selection is ordered, unique and ignores removed bookmarks', () => {
  const entries = [bookmark('Alice'), bookmark('Bob'), bookmark('Charlie')]
  assert.deepEqual(resolveSavedSelection(entries, ['BOB', 'bob', 'absent', 'Alice', 'Charlie']).map((p) => p.username), ['Bob', 'Alice'])
  assert.deepEqual(resolveSavedSelection(removeSavedProfile(entries, 'bob'), ['Bob', 'Alice']).map((p) => p.username), ['Alice'])
})

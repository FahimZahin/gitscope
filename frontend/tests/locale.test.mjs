import test from 'node:test'
import assert from 'node:assert/strict'
import { bangla } from '../src/i18n/messages.ts'
import { LANGUAGE_STORAGE_KEY, normalizeLanguage, readLanguage, persistLanguage, translate, translateKnown, localeTag, formatNumber, formatDate } from '../src/i18n/locale.ts'

test('language preference accepts supported languages only and survives unavailable storage', () => {
  assert.equal(normalizeLanguage('bn'), 'bn')
  assert.equal(normalizeLanguage('en'), 'en')
  for (const value of [null, 'BN', 'fr', '__proto__', {}, undefined]) assert.equal(normalizeLanguage(value), 'en')
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  assert.equal(readLanguage(storage), 'en')
  assert.equal(persistLanguage(storage, 'bn'), true)
  assert.equal(values.get(LANGUAGE_STORAGE_KEY), 'bn')
  assert.equal(readLanguage(storage), 'bn')
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readLanguage(blocked), 'en')
  assert.equal(persistLanguage(blocked, 'bn'), false)
})

test('every Bangla message has matching placeholders and non-empty translation', () => {
  const placeholders = value => [...value.matchAll(/\{([a-zA-Z]+)\}/g)].map(match => match[1]).sort()
  for (const [key, value] of Object.entries(bangla)) {
    assert.ok(value.trim(), key)
    assert.deepEqual(placeholders(value), placeholders(key), key)
    assert.equal(translate('en', key), key)
  }
  assert.equal(translate('bn', 'Overview'), 'সারসংক্ষেপ')
  assert.equal(translate('en', 'Save @{username}', { username: 'octocat' }), 'Save @octocat')
  assert.equal(translate('bn', 'Save @{username}', { username: 'octocat' }), '@octocat সংরক্ষণ করুন')
  assert.equal(translateKnown('bn', 'Ready'), 'প্রস্তুত')
  assert.equal(translateKnown('bn', 'unrecognized message'), 'unrecognized message')
  assert.equal(translateKnown('bn', '__proto__'), '__proto__')
  assert.equal(translate('bn', 'Joined {date}'), 'যোগদান: {date}')
})

test('localized numbers and dates use Bangladesh Bengali or US English without modifying source values', () => {
  assert.equal(localeTag('en'), 'en-US')
  assert.equal(localeTag('bn'), 'bn-BD')
  assert.equal(formatNumber('en', 123456), '123,456')
  assert.equal(formatNumber('bn', 123456), '১,২৩,৪৫৬')
  const utc = { month: 'long', year: 'numeric', timeZone: 'UTC' }
  const original = '2026-05-15T00:00:00Z'
  assert.equal(formatDate('en', original, utc), 'May 2026')
  assert.match(formatDate('bn', original, utc), /মে.*২০২৬/)
  assert.equal(formatDate('en', 'invalid'), 'Invalid Date')
})

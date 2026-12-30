import { bangla, type MessageKey } from './messages.ts'

export type Language = 'en' | 'bn'
export const LANGUAGE_STORAGE_KEY = 'gitscope-language'
export type MessageValues = Record<string, string | number>

export function normalizeLanguage(value: unknown): Language {
  return value === 'bn' ? 'bn' : 'en'
}

export function readLanguage(storage: Pick<Storage, 'getItem'>): Language {
  try { return normalizeLanguage(storage.getItem(LANGUAGE_STORAGE_KEY)) }
  catch { return 'en' }
}

export function persistLanguage(storage: Pick<Storage, 'setItem'>, language: Language) {
  try { storage.setItem(LANGUAGE_STORAGE_KEY, language); return true }
  catch { return false }
}

export function localeTag(language: Language) {
  return language === 'bn' ? 'bn-BD' : 'en-US'
}

export function translate(language: Language, key: MessageKey, values: MessageValues = {}) {
  const template = language === 'bn' ? bangla[key] : key
  return template.replace(/\{([a-zA-Z]+)\}/g, (match, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match)
}

// For fixed UI messages that arrive from an existing hook, not API/user data.
export function translateKnown(language: Language, message: string) {
  return Object.hasOwn(bangla, message) ? translate(language, message as MessageKey) : message
}

export function formatNumber(language: Language, value: number) {
  return new Intl.NumberFormat(localeTag(language)).format(value)
}

export function formatDate(language: Language, value: string | Date, options?: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString(localeTag(language), options)
}

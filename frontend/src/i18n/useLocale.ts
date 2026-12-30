import { createContext, useContext } from 'react'
import type { Language, MessageValues } from './locale'
import type { MessageKey } from './messages'

export type LocaleState = {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: MessageKey, values?: MessageValues) => string
  known: (message: string) => string
  number: (value: number) => string
  date: (value: string | Date, options?: Intl.DateTimeFormatOptions) => string
}

export const LocaleContext = createContext<LocaleState | null>(null)

export function useLocale() {
  const state = useContext(LocaleContext)
  if (!state) throw new Error('LocaleProvider is missing')
  return state
}

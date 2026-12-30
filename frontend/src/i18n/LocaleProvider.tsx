import { useEffect, useState, type ReactNode } from 'react'
import { LocaleContext } from './useLocale'
import { formatDate, formatNumber, persistLanguage, readLanguage, translate, translateKnown, type Language } from './locale'

export default function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    try { return readLanguage(window.localStorage) }
    catch { return 'en' }
  })

  useEffect(() => {
    document.documentElement.lang = language
    document.title = language === 'bn' ? 'GitScope | GitHub বিশ্লেষণ' : 'GitScope | GitHub Analytics'
    try { persistLanguage(window.localStorage, language) }
    catch { /* Language remains usable for the current session. */ }
  }, [language])

  return <LocaleContext.Provider value={{
    language, setLanguage,
    t: (key, values) => translate(language, key, values),
    known: message => translateKnown(language, message),
    number: value => formatNumber(language, value),
    date: (value, options) => formatDate(language, value, options),
  }}>{children}</LocaleContext.Provider>
}

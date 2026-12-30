import { useLocale } from '../../i18n/useLocale'
import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

type Theme = 'dark' | 'light'

function getInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem('gitscope-theme')

    if (stored === 'dark' || stored === 'light') {
      return stored
    }
  } catch {
    return 'dark'
  }

  return 'dark'
}

export default function ThemeToggle() {
  const { t } = useLocale()
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')

    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#090d17' : '#f6f7fb')

    try {
      localStorage.setItem('gitscope-theme', theme)
    } catch {
      return
    }
  }, [theme])

  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? t("Switch to light mode") : t("Switch to dark mode")}
      title={isDark ? t("Light mode") : t("Dark mode")}
      className="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-muted transition-colors hover:bg-primary-soft hover:text-primary"
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}
import { useLocale } from '../../i18n/useLocale'
import {
  UserRoundX,
  RefreshCw,
  Home,
  WifiOff,
  Clock3,
  LogIn,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { remainingSeconds, formatCooldown, type RateLimitSource } from '../../utils/rateLimit'

interface ProfileErrorProps {
  status: number
  message: string
  username: string
  retryAt?: number | null
  rateLimitSource?: RateLimitSource | null
  canSignIn?: boolean
  onRetry: () => void
  onHome: () => void
}

export default function ProfileError({
  status,
  message,
  username,
  retryAt = null,
  rateLimitSource = null,
  canSignIn = false,
  onRetry,
  onHome,
}: ProfileErrorProps) {
  const { t } = useLocale()
  const [now, setNow] = useState(Date.now)
  const isGitHubLimit = rateLimitSource === 'github'
  const remaining = status === 429 ? remainingSeconds(retryAt, now) : 0
  useEffect(() => {
    if (status !== 429 || retryAt === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [status, retryAt])

  const title =
    status === 404
      ? t("Developer not found")
      : status === 429
        ? isGitHubLimit ? t("GitHub request limit reached") : t("GitScope request limit reached")
        : status === 400
          ? t("Invalid username")
          : t("Unable to load developer")

  const Icon =
    status === 404
      ? UserRoundX
      : status === 429
        ? Clock3
        : WifiOff

  return (
    <section
      role="alert"
      className="panel flex min-h-80 flex-col items-center justify-center p-8 text-center"
    >
      <div className="mb-5 rounded-2xl bg-red-500/10 p-5 text-red-500">
        <Icon size={34} />
      </div>

      <h2 className="text-xl font-bold">{title}</h2>

      <p className="mt-3 break-all text-sm font-medium text-primary">
        @{username}
      </p>

      <p className="mt-3 max-w-md text-sm leading-6 text-muted">
        {status === 429 && retryAt !== null
          ? remaining > 0 ? t('{service} is temporarily limiting requests. You can retry when the cooldown ends.', { service: isGitHubLimit ? 'GitHub' : 'GitScope' })
            : t("The cooldown has ended. You can try again now.")
          : message}
      </p>
      {remaining > 0 && (
        <p className="mt-3 font-mono text-sm font-semibold text-primary" aria-label={t("Retry countdown")}>
          {t('Retry in {duration}', { duration: formatCooldown(remaining) })}
        </p>
      )}
      {status === 429 && isGitHubLimit && canSignIn && (
        <p className="mt-2 max-w-md text-sm text-muted">
          {t("Signing in with GitHub uses your authenticated API allowance instead of the shared anonymous allowance.")}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          disabled={remaining > 0}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={16} />
          {t("Try again")}
        </button>

        {status === 429 && isGitHubLimit && canSignIn && (
          <a href="/api/auth/github/login" className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500">
            <LogIn size={16} /> {t("Sign in with GitHub")}
          </a>
        )}
        <button
          type="button"
          onClick={onHome}
          className="flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-medium hover:bg-surface-hover"
        >
          <Home size={16} />
          {t("My profile")}
        </button>
      </div>
    </section>
  )
}
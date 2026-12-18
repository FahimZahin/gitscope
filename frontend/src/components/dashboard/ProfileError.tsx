import {
  UserRoundX,
  RefreshCw,
  Home,
  WifiOff,
  Clock3,
} from 'lucide-react'

interface ProfileErrorProps {
  status: number
  message: string
  username: string
  onRetry: () => void
  onHome: () => void
}

export default function ProfileError({
  status,
  message,
  username,
  onRetry,
  onHome,
}: ProfileErrorProps) {
  const title =
    status === 404
      ? 'Developer not found'
      : status === 429
        ? 'GitHub request limit reached'
        : status === 400
          ? 'Invalid username'
          : 'Unable to load developer'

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
        {message}
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <RefreshCw size={16} />
          Try again
        </button>

        <button
          type="button"
          onClick={onHome}
          className="flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-medium hover:bg-surface-hover"
        >
          <Home size={16} />
          My profile
        </button>
      </div>
    </section>
  )
}
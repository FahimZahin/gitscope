import { Download, LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import type { AuthState } from '../../hooks/useAuthSession'
import type { PwaState } from '../../hooks/usePwa'

export default function AccountSettings({ auth, onMyProfile, pwa }: {
  pwa: PwaState
  auth: AuthState
  onMyProfile: (username: string) => void
}) {
  const { session, busy, logout } = auth
  return (
    <section className="panel max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-4">
        {session?.avatarUrl ? (
          <img src={session.avatarUrl} alt="" className="size-16 rounded-2xl" referrerPolicy="no-referrer" />
        ) : <div className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary"><UserRound size={30} /></div>}
        <div>
          <h2 className="text-lg font-semibold">{session?.authenticated ? session.name || session.username : 'GitHub account'}</h2>
          <p className="text-sm text-muted">{session?.authenticated ? '@' + session.username : session?.mode === 'local' ? 'Local CLI authentication' : 'Not signed in'}</p>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-background p-4 text-sm">
        <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-positive" /> Authentication status</div>
        <p className="text-muted">{!session ? 'Checking backend configuration…'
          : session.authenticated ? 'Connected using GitHub OAuth. Your access token stays on the server.'
          : session.mode === 'local' ? 'The backend is using a GitHub CLI token. This is local development mode, not a browser sign-in.'
          : session.configured ? 'Sign in to enable authenticated contribution and commit analytics.'
          : 'GitHub OAuth is not configured. Public profile and repository lookup remain available.'}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {session?.authenticated ? <>
          <button onClick={() => session.username && onMyProfile(session.username)} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">My profile</button>
          <button disabled={busy} onClick={() => void logout()} className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-hover disabled:opacity-50"><LogOut size={16} />{busy ? 'Signing out…' : 'Sign out'}</button>
        </> : session?.configured && (
          <a href="/api/auth/github/login" className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><LogIn size={18} /> Sign in with GitHub</a>
        )}
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold"><Download size={18} className="text-primary" /> Install GitScope</div>
        <p className="text-muted">{pwa.installed ? 'GitScope is installed or running in standalone mode.' : 'Add GitScope to your device for quick access in its own window.'}</p>
        {pwa.canInstall && !pwa.installed
          ? <button type="button" onClick={() => void pwa.install()} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Install app</button>
          : !pwa.installed && <p className="text-muted">If supported, use your browser’s Install app or Add to Home Screen option.</p>}
        {pwa.installMessage && <p role="status" className="text-muted">{pwa.installMessage}</p>}
        <p className="text-muted"><strong>Offline fallback:</strong> {{ unavailable: 'Available in secure production builds.', preparing: 'Preparing…', ready: 'Ready', failed: 'Unavailable. Reload to retry.' }[pwa.offlineStatus]}. Live analytics and account data are not cached for offline use.</p>
      </div>
      <p className="border-t border-border pt-4 text-xs text-muted">{session?.authenticated && session.databaseEnabled ? "Bookmarks are stored in PostgreSQL for your GitHub account. Browser-only bookmarks are kept separate; recent searches remain local." : "Bookmarks and recent searches remain stored in this browser."} Signing out ends the GitScope session, not your GitHub website session.</p>
    </section>
  )
}

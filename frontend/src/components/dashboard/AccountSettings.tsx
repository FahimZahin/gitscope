import { useLocale } from '../../i18n/useLocale'
import { Download, LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import type { AuthState } from '../../hooks/useAuthSession'
import type { PwaState } from '../../hooks/usePwa'

export default function AccountSettings({ auth, onMyProfile, pwa }: {
  pwa: PwaState
  auth: AuthState
  onMyProfile: (username: string) => void
}) {
  const { t, known, language, setLanguage } = useLocale()
  const { session, busy, logout } = auth
  return (
    <section className="panel max-w-3xl space-y-6 p-6">
      <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
        <label className="block font-semibold" htmlFor="interface-language">{t('Interface language')}</label>
        <select id="interface-language" value={language}
          onChange={event => setLanguage(event.target.value === 'bn' ? 'bn' : 'en')}
          className="w-full max-w-xs rounded-xl border border-border bg-surface px-3 py-2 text-content">
          <option value="en" lang="en">English</option>
          <option value="bn" lang="bn">বাংলা</option>
        </select>
        <p className="text-muted">{t('Language preference is saved in this browser.')}</p>
        <p className="text-muted">{t('Core dashboard screens are translated. Advanced analytics panels, server messages and exported reports may remain in English.')}</p>
      </div>
      <div className="flex items-center gap-4">
        {session?.avatarUrl ? (
          <img src={session.avatarUrl} alt="" className="size-16 rounded-2xl" referrerPolicy="no-referrer" />
        ) : <div className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary"><UserRound size={30} /></div>}
        <div>
          <h2 className="text-lg font-semibold">{session?.authenticated ? session.name || session.username : t("GitHub account")}</h2>
          <p className="text-sm text-muted">{session?.authenticated ? '@' + session.username : session?.mode === 'local' ? t("Local CLI authentication") : t("Not signed in")}</p>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-background p-4 text-sm">
        <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-positive" /> {t("Authentication status")}</div>
        <p className="text-muted">{!session ? t("Checking backend configuration…")
          : session.authenticated ? t("Connected using GitHub OAuth. Your access token stays on the server.")
          : session.mode === 'local' ? t("The backend is using a GitHub CLI token. This is local development mode, not a browser sign-in.")
          : session.configured ? t("Sign in to enable authenticated contribution and commit analytics.")
          : t("GitHub OAuth is not configured. Public profile and repository lookup remain available.")}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {session?.authenticated ? <>
          <button onClick={() => session.username && onMyProfile(session.username)} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">{t("My profile")}</button>
          <button disabled={busy} onClick={() => void logout()} className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-hover disabled:opacity-50"><LogOut size={16} />{busy ? t("Signing out…") : t("Sign out")}</button>
        </> : session?.configured && (
          <a href="/api/auth/github/login" className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><LogIn size={18} /> {t("Sign in with GitHub")}</a>
        )}
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold"><Download size={18} className="text-primary" /> {t("Install GitScope")}</div>
        <p className="text-muted">{pwa.installed ? t("GitScope is installed or running in standalone mode.") : t("Add GitScope to your device for quick access in its own window.")}</p>
        {pwa.canInstall && !pwa.installed
          ? <button type="button" onClick={() => void pwa.install()} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">{t("Install app")}</button>
          : !pwa.installed && <p className="text-muted">{t("If supported, use your browser’s Install app or Add to Home Screen option.")}</p>}
        {pwa.installMessage && <p role="status" className="text-muted">{known(pwa.installMessage)}</p>}
        <p className="text-muted"><strong>{t("Offline fallback:")}</strong> {{ unavailable: t("Available in secure production builds."), preparing: t("Preparing…"), ready: t("Ready"), failed: t("Unavailable. Reload to retry.") }[pwa.offlineStatus]}. {t('Live analytics and account data are not cached for offline use.')}</p>
      </div>
      <p className="border-t border-border pt-4 text-xs text-muted">{session?.authenticated && session.databaseEnabled ? t("Bookmarks are stored in PostgreSQL for your GitHub account. Browser-only bookmarks are kept separate; recent searches remain local.") : t("Bookmarks and recent searches remain stored in this browser.")} {t('Signing out ends the GitScope session, not your GitHub website session.')}</p>
    </section>
  )
}

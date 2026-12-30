import { useLocale } from '../../i18n/useLocale'
export default function ProfileSkeleton() {
  const { t } = useLocale()
  return (
    <div
      role="status"
      aria-label={t("Loading developer profile")}
      className="motion-safe:animate-pulse"
    >
      <span className="sr-only">{t("Loading developer profile...")}</span>

      <div className="panel mb-6 flex items-center gap-5 p-6">
        <div className="size-20 shrink-0 rounded-2xl bg-surface-hover" />

        <div className="flex-1 space-y-3">
          <div className="h-5 w-1/3 rounded-lg bg-surface-hover" />
          <div className="h-4 w-2/3 rounded-lg bg-surface-hover" />
          <div className="h-3 w-1/2 rounded-lg bg-surface-hover" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="panel space-y-5 p-6">
            <div className="h-4 w-2/3 rounded-lg bg-surface-hover" />
            <div className="h-8 w-1/3 rounded-lg bg-surface-hover" />
            <div className="h-3 w-1/2 rounded-lg bg-surface-hover" />
          </div>
        ))}
      </div>
    </div>
  )
}
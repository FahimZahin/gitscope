import { useLocale } from '../../i18n/useLocale'
import { Component, Suspense, type ReactNode } from 'react'

function PanelFailure() {
  const { t } = useLocale()
  return <section role="alert" className="panel p-6">
    <p className="font-semibold">{t('Unable to load this panel.')}</p>
    <p className="mt-2 text-sm text-muted">{t('Reload the dashboard to try again.')}</p>
    <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-semibold text-primary hover:underline">{t('Reload dashboard')}</button>
  </section>
}

class PanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) return <PanelFailure />
    return this.props.children
  }
}

export default function LazyPanel({ children }: { children: ReactNode }) {
  const { t } = useLocale()
  return (
    <PanelBoundary>
      <Suspense fallback={<section role="status" className="panel p-6 text-sm text-muted">{t('Loading analytics panel…')}</section>}>
        {children}
      </Suspense>
    </PanelBoundary>
  )
}

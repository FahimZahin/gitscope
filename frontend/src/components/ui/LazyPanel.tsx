import { Component, Suspense, type ReactNode } from 'react'

class PanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) return (
      <section role="alert" className="panel p-6">
        <p className="font-semibold">Unable to load this panel.</p>
        <p className="mt-2 text-sm text-muted">Reload the dashboard to try again.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-semibold text-primary hover:underline">Reload dashboard</button>
      </section>
    )
    return this.props.children
  }
}

export default function LazyPanel({ children }: { children: ReactNode }) {
  return (
    <PanelBoundary>
      <Suspense fallback={<section role="status" className="panel p-6 text-sm text-muted">Loading analytics panel…</section>}>
        {children}
      </Suspense>
    </PanelBoundary>
  )
}

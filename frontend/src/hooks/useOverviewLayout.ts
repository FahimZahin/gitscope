import { useState } from 'react'
import {
  defaultOverviewLayout, readOverviewLayout, persistOverviewLayout,
  type OverviewLayout,
} from '../utils/dashboardLayout'

export function useOverviewLayout() {
  const [layout, setLayout] = useState<OverviewLayout>(() => {
    try { return readOverviewLayout(window.localStorage) }
    catch { return defaultOverviewLayout() }
  })
  const [storageFailed, setStorageFailed] = useState(false)

  function update(next: OverviewLayout) {
    setLayout(next)
    try { setStorageFailed(!persistOverviewLayout(window.localStorage, next)) }
    catch { setStorageFailed(true) }
  }

  return { layout, update, storageFailed }
}

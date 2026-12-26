import { useState } from 'react'
import { FileText, Download } from 'lucide-react'
import { createCsv, createPdf, reportFilename, type AnalyticsReport } from '../../utils/reportExport'

export default function ReportExport({ create, disabled = false, privateData = false }: {
  create: () => AnalyticsReport
  disabled?: boolean
  privateData?: boolean
}) {
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)

  function download(format: 'csv' | 'pdf') {
    try {
      const report = create()
      const blob = format === 'csv' ? new Blob([createCsv(report)], { type: 'text/csv;charset=utf-8' })
        : new Blob([createPdf(report)], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = reportFilename(report, format)
      document.body.append(link)
      try { link.click() } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setFailed(false)
      setMessage(format.toUpperCase() + ' download requested.')
    } catch {
      setFailed(true)
      setMessage('Unable to export this report. Please try again.')
    }
  }

  return <div className="flex flex-col items-start gap-1">
    <div role="group" aria-label="Export report" className="flex flex-wrap gap-2">
      <button type="button" disabled={disabled} onClick={() => download('csv')} className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-muted hover:text-primary disabled:opacity-50"><Download size={15} /> CSV</button>
      <button type="button" disabled={disabled} onClick={() => download('pdf')} className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-muted hover:text-primary disabled:opacity-50"><FileText size={15} /> PDF</button>
    </div>
    {privateData && <p className="text-xs text-muted">Exports may contain account-visible data. Share carefully.</p>}
    {message && <p role={failed ? 'alert' : 'status'} className={'text-xs ' + (failed ? 'text-red-500' : 'text-muted')}>{message}</p>}
  </div>
}

import { ReportPageShell } from '@/components/report-form/ReportPageShell'
import { REPORT_TYPES } from '@/constants'

/** Report a found pet: the Guided Journey (components/report-form/ReportPageShell). */
export function ReportFoundPage() {
  return <ReportPageShell reportType={REPORT_TYPES.FOUND} />
}

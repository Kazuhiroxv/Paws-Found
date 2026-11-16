import { ReportPageShell } from '@/components/report-form/ReportPageShell'
import { REPORT_TYPES } from '@/constants'

/** Report a lost pet: the Guided Journey (components/report-form/ReportPageShell). */
export function ReportLostPage() {
  return <ReportPageShell reportType={REPORT_TYPES.LOST} />
}

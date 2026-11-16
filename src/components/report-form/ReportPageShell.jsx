import { Clock, Lock, ShieldCheck } from 'lucide-react'
import { Container } from '@/components/ui'
import landscapeStrip from '@/assets/img-021-landscape-strip.webp'
import { REPORT_TYPES } from '@/constants'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { NewReportForm } from './ReportForm'
import { ReportGuidance } from './ReportGuidance'

/**
 * The Report lost and Report found pages (Guided Journey, 2026-11-16): one
 * shell, two atmospheres. A compact title, so the first question is on the
 * first screen; IMG-021 as a faded strip behind it from 640px (amber-warmed
 * for a lost pet, teal-cooled for a found one); leaves at the canvas's foot.
 * The wizard does the rest.
 */
export function ReportPageShell({ reportType }) {
  const isLost = reportType === REPORT_TYPES.LOST

  return (
    <div className={cn('relative isolate -my-8 overflow-clip pt-4 pb-6 sm:pt-6', isLost ? 'lost-ground' : 'found-ground')}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-56 overflow-hidden sm:block">
        <img src={landscapeStrip} alt="" className="size-full object-cover object-[70%_60%] opacity-45" />
        <span className={cn('absolute inset-0 mix-blend-multiply', isLost ? 'bg-accent/20' : 'bg-brand/15')} />
        <span className={cn('absolute inset-0 bg-gradient-to-r to-transparent', isLost ? 'from-lost-soft/90 via-lost-soft/40' : 'from-found-soft/90 via-found-soft/40')} />
        <span className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-surface" />
      </div>
      <Leaves className="absolute bottom-0 -left-6 -z-10 hidden w-40 lg:block" />
      <Leaves className="absolute -right-6 bottom-0 -z-10 hidden w-40 -scale-x-100 lg:block" />

      <Container className="flex max-w-[92rem]! flex-col gap-4 sm:gap-6">
        <title>{`${isLost ? t('nav.reportLost') : t('nav.reportFound')} · Paws&Found`}</title>

        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-[2rem]">
              {isLost ? t('reportPage.lostTitleBefore') : t('reportPage.foundTitleBefore')}{' '}
              <span className={isLost ? 'text-lost' : 'text-found'}>{isLost ? t('reportPage.lostWord') : t('reportPage.foundWord')}</span>{' '}
              {t('reportPage.titleAfter')}
            </h1>
            <p className="hidden text-fg sm:block">{isLost ? t('reportPage.lostLead') : t('reportPage.foundLead')}</p>
          </div>
          <ul className="hidden flex-col gap-1 text-sm lg:flex">
            <li className={cn('flex items-center gap-2 font-semibold', isLost ? 'text-lost' : 'text-found')}>
              {isLost ? <Clock size={15} aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
              {isLost ? t('reportPage.lostUrgent') : t('reportPage.foundSafe')}
            </li>
            <li className="flex items-center gap-2 text-fg-muted">
              <Lock size={14} aria-hidden="true" />
              {t('reportPage.noAddress')}
            </li>
          </ul>
        </header>

        {/* The tips are passed in and rendered at the foot of each step, after
            the fields in the DOM as well as on screen. */}
        <NewReportForm reportType={reportType} guidance={<ReportGuidance reportType={reportType} />} />
      </Container>
    </div>
  )
}

/** A cluster of leaves in the brand's teals, for the canvas's lower corners. */
function Leaves({ className }) {
  const leaf = 'M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z'
  return (
    <svg aria-hidden="true" viewBox="0 0 220 200" className={cn('pointer-events-none', className)}>
      <g className="fill-brand-hover">
        <path d={leaf} transform="translate(20 190) rotate(-70) scale(1.3)" opacity="0.8" />
        <path d={leaf} transform="translate(40 195) rotate(-40) scale(1.5)" opacity="0.75" />
        <path d={leaf} transform="translate(30 198) rotate(-10) scale(1.2)" opacity="0.65" />
      </g>
      <g className="fill-brand">
        <path d={leaf} transform="translate(70 200) rotate(-55) scale(1.1)" opacity="0.6" />
        <path d={leaf} transform="translate(10 160) rotate(-95) scale(0.9)" opacity="0.5" />
      </g>
    </svg>
  )
}

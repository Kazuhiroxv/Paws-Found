import { Link } from 'react-router-dom'
import { ArrowRight, Compass, House } from 'lucide-react'
import catPhoto from '@/assets/img-035-help-hero-sm.webp'
import { Container } from '@/components/ui'
import { t } from '@/i18n'

/**
 * 404 (bold pass, 29 Nov 2026): the curious cat from Help, wondering where the
 * page went, and a drawn route with the two ways back: home or the reports.
 */
export function NotFoundPage() {
  return (
    <Container className="grid items-center gap-10 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <div className="flex flex-col gap-5">
        <p aria-hidden="true" className="text-[6rem] leading-none font-extrabold tracking-tighter text-transparent [-webkit-text-stroke:2px_var(--color-accent)] sm:text-[8rem]">404</p>
        <h1 className="text-[2.4rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[3rem]">{t('system.notFound')}</h1>
        <p className="max-w-md text-lg text-fg">{t('system.notFoundBody')}</p>
        <p className="text-fg-muted">{t('system.checkAddress')}</p>
        <div className="flex flex-wrap gap-3">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-brand-deep px-5 font-bold text-fg-inverted transition hover:bg-brand-hover">
            <House size={17} aria-hidden="true" />
            {t('system.home')}
          </Link>
          <Link to="/explore" className="group inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong bg-panel px-5 font-bold text-brand-deep transition hover:border-brand">
            <Compass size={17} aria-hidden="true" />
            {t('nav.explore')}
            <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Link>
        </div>
      </div>
      <figure className="relative">
        <svg aria-hidden="true" viewBox="0 0 200 80" fill="none" className="absolute -top-12 -left-8 h-20 w-56 overflow-visible">
          <path d="M4 70C40 20 80 74 120 40S170 10 196 26" stroke="#f4a340" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
          <circle cx="196" cy="26" r="5" fill="#157a78" />
        </svg>
        <img src={catPhoto} alt="" width="800" height="450" className="hero-photo-in aspect-[4/3] w-full rounded-environment object-cover object-[68%_40%] shadow-raised ring-[10px] ring-white" />
      </figure>
    </Container>
  )
}

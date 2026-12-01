import { Link } from 'react-router-dom'
import { House, Lock, UserRound } from 'lucide-react'
import doorPhoto from '@/assets/img-036-about-hero-sm.webp'
import { Container } from '@/components/ui'
import { t } from '@/i18n'

/**
 * Wrong role for this page (bold pass, 1 Dec 2026): the doorway from About,
 * because this door belongs to someone else's workspace, and the two ways
 * back. Same words as before; only the layout changed.
 */
export function UnauthorizedPage() {
  return (
    <Container className="grid items-center gap-10 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <title>{`${t('shell.access.title')} · Paws&Found`}</title>
      <div className="flex flex-col gap-5">
        <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-lost ring-8 ring-accent-soft/50">
          <Lock size={26} aria-hidden="true" />
        </span>
        <h1 className="text-[2.4rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[3rem]">{t('shell.access.title')}</h1>
        <p className="max-w-md text-lg text-fg">{t('system.unauthorized')}</p>
        <div className="flex flex-col gap-1 border-l-4 border-accent pl-4">
          <p className="font-bold text-fg">{t('system.otherRole')}</p>
          <p className="max-w-md text-fg-muted">{t('system.otherRoleBody')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-brand-deep px-5 font-bold text-fg-inverted transition hover:bg-brand-hover">
            <UserRound size={17} aria-hidden="true" />
            {t('system.myAccount')}
          </Link>
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong bg-panel px-5 font-bold text-brand-deep transition hover:border-brand">
            <House size={17} aria-hidden="true" />
            {t('system.home')}
          </Link>
        </div>
      </div>
      <figure className="relative">
        <img src={doorPhoto} alt="" width="800" height="450" className="hero-photo-in aspect-[4/3] w-full rounded-environment object-cover object-[60%_50%] shadow-raised ring-[10px] ring-white" />
        <span aria-hidden="true" className="absolute -bottom-5 -left-5 flex size-16 items-center justify-center rounded-full bg-accent text-fg shadow-raised">
          <Lock size={26} />
        </span>
      </figure>
    </Container>
  )
}

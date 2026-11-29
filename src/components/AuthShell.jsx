import { Heart, Scale, ShieldCheck } from 'lucide-react'
import authPhoto from '@/assets/img-036-about-hero.webp'
import authPhotoSmall from '@/assets/img-036-about-hero-sm.webp'
import { Container } from '@/components/ui'
import { t } from '@/i18n'

/** Three things this system actually does, beside the form that gets you into it. */
const REASONS = [
  { icon: Heart, key: 'community' },
  { icon: Scale, key: 'explains' },
  { icon: ShieldCheck, key: 'coordinator' },
]

/**
 * The frame around signing in and registering (bold pass, 29 Nov 2026).
 *
 * A split screen: on the left a deep-teal panel with white contour lines, the
 * welcome, the three reasons and the doorway photograph (IMG-036) with an
 * amber route arriving at it; on the right the form. Nothing is written over
 * the photograph. Phones get a slim strip of the same photograph above the
 * form, so the page keeps its warmth without pushing the form down.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children  The form column.
 */
export function AuthShell({ children }) {
  return (
    <Container className="grid items-stretch gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-14">
      <section
        aria-label={t('auth.shell.headline')}
        className="auth-panel relative isolate hidden min-w-0 flex-col gap-7 overflow-hidden rounded-environment bg-brand-deep p-9 text-fg-inverted shadow-raised lg:flex xl:p-11"
      >
        <span aria-hidden="true" className="absolute -top-24 -right-24 -z-10 size-80 rounded-full bg-brand/40 blur-3xl" />
        <span aria-hidden="true" className="absolute -bottom-28 -left-16 -z-10 size-72 rounded-full bg-accent/25 blur-3xl" />

        <p className="rise-in text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance">
          {t('auth.shell.headline')} <span className="text-accent">{t('auth.shell.headlineAccent')}</span>
        </p>

        <ul className="flex flex-col gap-3">
          {REASONS.map((reason, index) => {
            const Icon = reason.icon
            return (
              <li key={reason.key} className="rise-in flex items-start gap-3.5 rounded-card bg-white/8 p-3.5 ring-1 ring-white/10" style={{ '--i': index + 1 }}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-fg">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{t(`auth.shell.${reason.key}`)}</span>
                  <span className="text-sm text-seafoam">{t(`auth.shell.${reason.key}Body`)}</span>
                </span>
              </li>
            )
          })}
        </ul>

        <div className="relative mt-auto">
          <svg aria-hidden="true" viewBox="0 0 200 60" fill="none" className="absolute -top-10 left-2 h-12 w-48 overflow-visible">
            <path d="M4 50C40 10 90 54 130 24S180 8 196 30" pathLength="1" stroke="#f4a340" strokeWidth="3" strokeDasharray="0.02 0.03" strokeLinecap="round" />
          </svg>
          <img
            src={authPhoto}
            srcSet={`${authPhotoSmall} 800w, ${authPhoto} 1600w`}
            sizes="(min-width: 64rem) 40vw, 100vw"
            alt={t('auth.shell.imageAlt')}
            width="1600"
            height="900"
            className="hero-photo-in aspect-[16/9] w-full rounded-card object-cover object-[60%_50%] ring-4 ring-white/15"
          />
        </div>
      </section>

      <div className="flex min-w-0 flex-col gap-6">
        <img
          src={authPhotoSmall}
          alt=""
          width="800"
          height="450"
          className="h-28 w-full rounded-environment object-cover object-[62%_55%] lg:hidden"
        />
        {children}
      </div>
    </Container>
  )
}

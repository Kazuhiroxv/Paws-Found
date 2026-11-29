import { Check, Megaphone, Search, Settings2, ShieldCheck, X } from 'lucide-react'
import { useScrollSpy } from '@/hooks/useMotion'
import { cn } from '@/utils/cn'
import { t, tList } from '@/i18n'

/**
 * About: "A case, hand to hand" (bold visual pass, 28 Nov 2026).
 *
 * A scroll-told story, unlike anything on Home: on a laptop the left side
 * stays in place and changes as each person in a case scrolls past on the
 * right: a large badge, the role's name, a counter and a progress ring.
 * Each step says what that person can do and what they never can, taken from
 * the role matrix (docs/role-permissions.md). On a phone it reads straight
 * down. With reduced motion the changes are instant.
 */
const ROLES = [
  { key: 'owner', icon: Search, tone: 'bg-accent text-fg' },
  { key: 'finder', icon: Megaphone, tone: 'bg-found text-white' },
  { key: 'coordinator', icon: ShieldCheck, tone: 'bg-brand-deep text-fg-inverted' },
  { key: 'admin', icon: Settings2, tone: 'bg-fg text-white' },
]
const IDS = ROLES.map((role) => `role-${role.key}`)

export function RolesStory() {
  const spied = useScrollSpy(IDS, 420)
  const activeIndex = Math.max(0, IDS.indexOf(spied))
  const r = 56
  const c = 2 * Math.PI * r

  return (
    <section data-reveal aria-labelledby="roles-heading" className="relative isolate bg-warm-band py-14 sm:py-20">
      <div className="mx-auto grid w-full max-w-[80rem] gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:px-8">
        {/* The stage: stays in view on a laptop. */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="roles-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">
            {t('about.roles.title')}
          </h2>
          <p className="soft-enter mt-2 max-w-md text-fg sm:text-lg" style={{ '--i': 1 }}>{t('about.roles.lead')}</p>

          <div aria-hidden="true" className="mt-10 hidden items-center gap-8 lg:flex">
            <div className="relative size-36 shrink-0">
              <svg viewBox="0 0 128 128" className="absolute inset-0 size-full -rotate-90">
                <circle cx="64" cy="64" r={r} fill="none" strokeWidth="5" className="stroke-border" />
                <circle
                  cx="64" cy="64" r={r} fill="none" strokeWidth="5" strokeLinecap="round"
                  className="stroke-accent transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
                  strokeDasharray={c} strokeDashoffset={c * (1 - (activeIndex + 1) / ROLES.length)}
                />
              </svg>
              {ROLES.map((role, index) => {
                const Icon = role.icon
                return (
                  <span
                    key={role.key}
                    className={cn(
                      'absolute inset-4 flex items-center justify-center rounded-full shadow-raised transition duration-500 motion-reduce:transition-none',
                      role.tone,
                      index === activeIndex ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
                    )}
                  >
                    <Icon size={44} strokeWidth={1.8} />
                  </span>
                )
              })}
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-accent-hover tabular-nums">
                {String(activeIndex + 1).padStart(2, '0')} <span className="text-fg-muted">/ {String(ROLES.length).padStart(2, '0')}</span>
              </p>
              <div className="grid">
                {ROLES.map((role, index) => (
                  <p
                    key={role.key}
                    className={cn(
                      '[grid-area:1/1] text-[2.1rem] leading-[1.1] font-extrabold tracking-tight text-fg transition duration-500 motion-reduce:transition-none',
                      index === activeIndex ? 'translate-y-0 opacity-100' : index < activeIndex ? '-translate-y-4 opacity-0' : 'translate-y-4 opacity-0',
                    )}
                  >
                    {t(`about.roles.${role.key}.title`)}
                  </p>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-8 hidden max-w-sm text-sm text-fg-muted lg:block">{t('about.roles.note')}</p>
        </div>

        {/* The steps. A rail on the left fills as the story moves on. */}
        <ol className="relative flex flex-col gap-6 lg:gap-[30vh] lg:py-[12vh] lg:pl-10">
          <span aria-hidden="true" className="absolute top-0 bottom-0 left-0 hidden w-1 rounded-pill bg-border lg:block" />
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 hidden w-1 rounded-pill bg-accent transition-[height] duration-700 ease-out motion-reduce:transition-none lg:block"
            style={{ height: `${((activeIndex + 1) / ROLES.length) * 100}%` }}
          />
          {ROLES.map((role, index) => {
            const Icon = role.icon
            const on = index === activeIndex
            return (
              <li
                key={role.key}
                id={`role-${role.key}`}
                className={cn(
                  'relative rounded-environment bg-panel p-6 shadow-card ring-1 ring-border transition duration-500 sm:p-8 motion-reduce:transition-none',
                  on ? 'lg:shadow-raised lg:ring-accent/40' : 'lg:opacity-55',
                )}
              >
                <span aria-hidden="true" className={cn('absolute top-8 -left-[2.95rem] hidden size-4 rounded-full ring-4 ring-warm-band transition-colors lg:block', on ? 'bg-accent' : 'bg-border-strong')} />
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className={cn('flex size-11 items-center justify-center rounded-full lg:hidden', role.tone)}>
                    <Icon size={22} />
                  </span>
                  <h3 className="text-2xl font-extrabold tracking-tight text-brand-deep">
                    <span className="sr-only">{index + 1}. </span>
                    {t(`about.roles.${role.key}.title`)}
                  </h3>
                </div>
                <p className="mt-3 text-lg leading-relaxed text-fg">{t(`about.roles.${role.key}.body`)}</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-card bg-found-soft/70 p-4">
                    <p className="text-sm font-extrabold text-found">{t('about.roles.can')}</p>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm text-fg">
                      {tList(`about.roles.${role.key}.can`).map((item) => (
                        <li key={item} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-found" aria-hidden="true" />{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-card bg-surface-muted p-4">
                    <p className="text-sm font-extrabold text-fg-muted">{t('about.roles.never')}</p>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm text-fg">
                      {tList(`about.roles.${role.key}.never`).map((item) => (
                        <li key={item} className="flex gap-2"><X size={16} className="mt-0.5 shrink-0 text-lost" aria-hidden="true" />{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

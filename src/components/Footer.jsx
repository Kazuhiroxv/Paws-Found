import { Link } from 'react-router-dom'
import { ArrowRight, Users } from 'lucide-react'
import logoLockup from '@/assets/pawsfound-logo-horizontal.webp'
import { Button, Container } from '@/components/ui'
import { WovenVeil } from '@/components/PatternVeil'
import { RouteOrnament } from '@/components/Ornament'
import footerHorizon from '@/assets/img-019-footer-horizon.webp'
import { t } from '@/i18n'
import { Rich } from '@/i18n/Rich'

/**
 * Site footer.
 *
 * Grouped into columns that mirror what people came to do — explore, report,
 * understand, get help — rather than one undifferentiated row of links.
 */
const COLUMNS = [
  {
    key: 'explore',
    links: [
      { to: '/explore?type=lost', key: 'browseLost' },
      { to: '/explore?type=found', key: 'browseFound' },
      { to: '/explore', key: 'searchAll' },
      { to: '/home-again', key: 'homeAgain' },
    ],
  },
  {
    key: 'report',
    links: [
      { to: '/report/lost', key: 'reportLost' },
      { to: '/report/found', key: 'reportFound' },
    ],
  },
  {
    key: 'about',
    links: [
      { to: '/about', key: 'aboutUs' },
      { to: '/about#journey', key: 'howItWorks' },
    ],
  },
  {
    key: 'help',
    links: [
      { to: '/help', key: 'helpSafety' },
      { to: '/help#safety', key: 'safeHandovers' },
      { to: '/privacy', key: 'privacy' },
      // Correction 7: what Paws&Found is not, in full.
      { to: '/disclaimer', key: 'disclaimer' },
    ],
  },
]

/**
 * The short form of the disclaimer, under every public page. Academic, no
 * money, no affiliation — the three things the instructor asked to be said —
 * and a link to the full page rather than all of it here.
 */
function FooterNotice({ className }) {
  return (
    <p className={className} data-footer-notice="">
      <Rich
        k="shell.footer.notice"
        tags={{
          link: (text) => (
            <Link to="/disclaimer" className="font-semibold underline underline-offset-4">
              {text}
            </Link>
          ),
        }}
      />
    </p>
  )
}

export function Footer() {
  return (
    // The page ends on a horizon: the links sit on the warm layer, and the
    // illustrated band closes the page underneath them — hills, a dog and a
    // cat watching a low sun. IMG-019's sky is transparent, so the wave along
    // its top edge meets the warm fill above it instead of cutting a white
    // rectangle out of the page.
    <footer className="relative isolate mt-auto overflow-hidden border-t border-border bg-surface-warm">
      <WovenVeil />
      <RouteOrnament tone="teal" size={520} className="-top-10 -right-32 rotate-3" />
      {/* Bold pass: the page's last word, large, with the route running under it. */}
      <Container className="relative pt-12 pb-2">
        <p className="max-w-3xl text-[2rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance text-brand-deep sm:text-[2.8rem]" style={{ fontFamily: 'var(--font-display)' }}>
          {t('about.closingTitle')}
        </p>
        <svg aria-hidden="true" viewBox="0 0 1200 30" preserveAspectRatio="none" fill="none" className="mt-4 h-6 w-full">
          <path d="M0 18C200 4 380 28 600 16S1000 6 1180 16" stroke="#f4a340" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx="1188" cy="16" r="6" fill="#157a78" />
        </svg>
      </Container>
      {/* Phones: the four link groups sit two by two, tablets four across, with
          the brand block and the call-to-action card spanning the row. Stacked
          one above another they made the footer longer than a phone screen. */}
      <Container className="relative grid grid-cols-2 gap-x-8 gap-y-7 py-9 sm:grid-cols-4 lg:grid-cols-[1.7fr_repeat(4,1fr)_1.5fr]">
        <div className="col-span-2 flex flex-col gap-2.5 sm:col-span-4 lg:col-span-1">
          <Link to="/" className="flex w-fit items-center">
            <img src={logoLockup} alt="Paws&Found" className="h-10 w-auto" />
          </Link>
          <p className="text-sm text-fg-muted">{t('shell.footer.tagline')}</p>

        </div>

        {COLUMNS.map((column) => (
          <nav key={column.key} aria-label={t(`shell.footer.${column.key}`)}>
            <h2 className="text-sm font-semibold text-fg">{t(`shell.footer.${column.key}`)}</h2>
            <ul className="mt-2 flex flex-col gap-0.5">
              {column.links.map((link) => (
                <li key={link.to + link.key}>
                  <Link
                    to={link.to}
                    className="inline-block py-1 text-sm text-fg-muted underline decoration-border-strong underline-offset-4 transition-colors hover:text-brand hover:decoration-brand"
                  >
                    {t(`shell.footer.${link.key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* The one thing in the footer that asks for an action, so it is the
            one thing that lifts off it. */}
        <div className="col-span-2 self-start rounded-card border border-brand/15 bg-brand-soft p-4 shadow-card sm:col-span-4 lg:col-span-1">
          <p className="flex items-start gap-2 text-sm font-semibold text-fg">
            <Users size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            {t('shell.footer.ctaTitle')}
          </p>
          {/* `fg` rather than `fg-muted`: this card sits on `brand-soft`,
              where the muted ink measures 4.14:1 — the lowest reading in the
              interface and the furthest under AA. */}
          <p className="mt-1.5 text-sm text-fg">{t('shell.footer.ctaBody')}</p>
          <Button as={Link} to="/explore" size="sm" className="mt-3">
            {t('shell.footer.ctaButton')}
            <ArrowRight size={14} aria-hidden="true" />
          </Button>
        </div>
      </Container>

      <Container className="relative pb-6">
        <FooterNotice className="max-w-3xl border-t border-border pt-4 text-sm text-fg-muted" />
      </Container>

      {/* The horizon, and the copyright line sitting on it.

          One block rather than an image with text under it: the band carries
          its own dark ground, so the line reads as part of the scene instead
          of a caption beneath a picture. `aria-hidden` because it says
          nothing — the words are the words below it.

          The footer used to run to most of a viewport, and the height was not
          the artwork: IMG-019's top 23% was fully transparent, so it rendered
          as a field of empty cream as tall as the navigation above it. That is
          trimmed out of the file now, and the band is pulled up under the
          links so the wave begins where the navigation ends. What is left is
          the picture.

          Hidden below `sm`: at 390px a 4:1 band is a sliver of mud, and the
          phone footer is long enough already. */}
      <div className="relative isolate -mt-4 hidden sm:block lg:-mt-10">
        <img
          src={footerHorizon}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="pointer-events-none w-full select-none"
        />
        <Container className="absolute inset-x-0 bottom-0 pb-4">
          <p className="text-sm text-fg-inverted/75">{t('shell.footer.copyright')}</p>
        </Container>
      </div>

      {/* Phones get the same words on the plain warm ground. */}
      <div className="border-t border-border sm:hidden">
        <Container className="py-4">
          <p className="text-sm text-fg-muted">{t('shell.footer.copyright')}</p>
        </Container>
      </div>
    </footer>
  )
}

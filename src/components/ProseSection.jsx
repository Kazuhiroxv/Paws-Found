import { useMemo } from 'react'
import { SectionHeading } from '@/components/SectionHeading'
import { Container } from '@/components/ui'
import { useScrollSpy } from '@/hooks/useMotion'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * A titled section of a long reading page — the Privacy Notice and the
 * Disclaimer. Moved out of the Privacy page when the Disclaimer needed the
 * same two pieces (Correction 7).
 */
export function ProseSection({ id, title, children }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4">
      <SectionHeading title={title} />
      <div className="flex flex-col gap-4 leading-relaxed text-fg-muted">{children}</div>
    </section>
  )
}

/** A plain bulleted list of sentences. */
export function ProseList({ items }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-border-strong" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * The shell of a long reading page: the text at a reading measure, and from
 * lg an "On this page" list beside it that stays in view and marks the
 * section being read. Below lg the list is left out — the page is one column
 * and the headings are enough.
 *
 * @param {Object} props
 * @param {{ id: string, title: string }[]} props.sections  In page order.
 */
export function ReadingLayout({ sections, children }) {
  const ids = useMemo(() => sections.map((section) => section.id), [sections])
  const active = useScrollSpy(ids, 140)
  return (
    <Container className="grid gap-10 lg:grid-cols-[minmax(0,45rem)_15rem] lg:justify-center lg:gap-16">
      <div className="flex min-w-0 flex-col gap-10">{children}</div>
      <nav aria-label={t('common.onThisPage')} className="hidden lg:block">
        <div className="sticky top-24 flex flex-col gap-1 border-l-2 border-border pl-4">
          <p className="mb-1 text-sm font-bold text-brand-deep">{t('common.onThisPage')}</p>
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={active === section.id ? 'true' : undefined}
              className={cn(
                '-ml-[1.125rem] border-l-2 py-1 pl-4 text-sm transition-colors',
                active === section.id ? 'border-brand font-semibold text-brand-deep' : 'border-transparent text-fg-muted hover:text-fg',
              )}
            >
              {section.title}
            </a>
          ))}
        </div>
      </nav>
    </Container>
  )
}

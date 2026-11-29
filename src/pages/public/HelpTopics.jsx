import { ArrowRight, Camera, HeartHandshake, KeyRound, Lock, ShieldCheck, Users } from 'lucide-react'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import { ShowcaseTile } from '@/components/Spotlight'
import { t } from '@/i18n'

/**
 * Help: "Start here" (bold visual pass, 28 Nov 2026). The help topics as a
 * bento of link tiles under the opening, the pattern help centres use: one
 * glance shows every topic, one click goes to it. Each tile is a link to the
 * section's own anchor, so it works without script and with a keyboard.
 */
const TOPICS = [
  { id: 'reporting', icon: Camera, tone: 'dark', span: 'col-span-2 md:row-span-2' },
  { id: 'matches', icon: HeartHandshake, tone: 'warm', span: 'md:col-span-2' },
  { id: 'verification', icon: ShieldCheck, tone: 'light', span: 'md:col-span-2' },
  { id: 'safety', icon: Users, tone: 'light', span: 'md:col-span-2' },
  { id: 'privacy', icon: Lock, tone: 'light', span: 'md:col-span-1' },
  { id: 'account', icon: KeyRound, tone: 'warm', span: 'max-md:col-span-2 md:col-span-1' },
]

export function HelpTopics() {
  return (
    <section data-reveal aria-labelledby="topics-heading" className="bg-surface pt-16 pb-4 sm:pt-20">
      <div className="mx-auto flex w-full max-w-(--container-page) flex-col gap-6 px-4 sm:px-6 lg:px-8">
        <h2 id="topics-heading" className="soft-enter text-[1.75rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.1rem]">
          {t('help.topics.title')}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-6 md:grid-rows-[auto_auto]">
          {TOPICS.map((topic, index) => (
            <ShowcaseTile
              key={topic.id}
              as="a"
              href={`#${topic.id}`}
              icon={topic.icon}
              tone={topic.tone}
              title={t(`help.rail.${topic.id}`)}
              body={t(`help.topics.${topic.id}`)}
              bodyClassName={topic.id === 'reporting' ? undefined : 'hidden sm:block'}
              className={`soft-enter max-sm:p-4 outline-none focus-visible:ring-2 focus-visible:ring-brand ${topic.span}`}
              style={{ '--i': index + 1 }}
            >
              {topic.id === 'reporting' && (
                <img src={lostPhoto} alt="" loading="lazy" className="mt-2 hidden aspect-[16/10] w-full rounded-card object-cover object-[50%_40%] ring-4 ring-white/10 transition-transform duration-500 group-hover:scale-[1.02] md:block" />
              )}
              <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-bold ${topic.tone === 'dark' ? 'text-accent' : 'text-brand-hover'}`}>
                {t('help.topics.open')}
                <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
              </span>
            </ShowcaseTile>
          ))}
        </div>
      </div>
    </section>
  )
}

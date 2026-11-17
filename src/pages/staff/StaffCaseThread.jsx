import { MessageSquareText, Settings2, UserRoundCheck } from 'lucide-react'
import { MATCH_STATUSES, wasWithdrawn } from '@/constants'
import { formatDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * A pairing's case thread (Operations Desk, 2026-11-16): what happened to it,
 * oldest first, in three kinds the eye can tell apart — a status change, a
 * coordinator's request, a reporter's answer. Quiet rows on a rule, not chat
 * bubbles.
 *
 * Built only from what the API gives staff: when the pairing was raised, its
 * current stage and when it got there, and the answers each coordinator was
 * sent. The wording of a coordinator's question goes to both reporters and is
 * not returned to this page, so the request is shown without it.
 */
export function CaseThread({ match, replies, className, title, lost, found }) {
  const withdrawn = lost && found && wasWithdrawn(match.status, lost, found)
  const entries = [
    { key: 'raised', kind: 'system', title: t('staff.thread.raised', { score: match.score }), when: match.createdAt },
  ]
  if (match.status !== MATCH_STATUSES.SUGGESTED) {
    entries.push({
      key: 'stage',
      kind: match.status === MATCH_STATUSES.UNDER_REVIEW ? 'coordinator' : 'system',
      title: t(`staff.thread.stage.${withdrawn ? 'withdrawn' : match.status}`),
      when: match.updatedAt,
    })
  }
  for (const reply of [...replies].reverse()) {
    entries.push({ key: `r${reply.id}`, kind: 'reporter', title: reply.title, titleLang: 'en', body: reply.body, when: reply.createdAt })
  }

  return (
    <section aria-labelledby={`thread-${match.id}`} className={cn('rounded-[1.75rem] bg-panel p-5 shadow-card ring-1 ring-black/5 sm:p-6', className)}>
      <h2 id={`thread-${match.id}`} className="text-lg font-bold text-fg">{title ?? t('staff.thread.title')}</h2>
      <ol className="mt-4 flex flex-col">
        {entries.map((entry, index) => {
          const Icon = KIND_ICONS[entry.kind]
          return (
            <li key={entry.key} className="relative flex gap-3 pb-5 last:pb-0">
              {index < entries.length - 1 && <span aria-hidden="true" className="absolute top-8 bottom-0 left-[15px] w-px bg-border" />}
              <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', KIND_STYLES[entry.kind])}>
                <Icon size={15} />
              </span>
              <div className="min-w-0 pt-1">
                <p className="text-xs font-semibold text-fg-muted">{t(`staff.thread.kind.${entry.kind}`)}</p>
                <p className="font-semibold text-fg" lang={entry.titleLang}>{entry.title}</p>
                {entry.body && <p className="mt-1 text-sm whitespace-pre-line text-fg">{entry.body}</p>}
                <p className="mt-0.5 text-xs text-fg-muted">{formatDateTime(entry.when)}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const KIND_ICONS = { system: Settings2, coordinator: UserRoundCheck, reporter: MessageSquareText }
const KIND_STYLES = {
  system: 'bg-surface-muted text-fg-muted',
  coordinator: 'bg-brand-soft text-brand-hover',
  reporter: 'bg-accent-soft text-lost',
}

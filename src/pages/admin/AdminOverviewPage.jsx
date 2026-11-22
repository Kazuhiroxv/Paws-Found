import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Flag,
  Heart,
  Link2,
  LockKeyhole,
  PawPrint,
  PencilLine,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { LoadingSkeleton } from '@/components/ui'
import { LineTrend } from '@/components/LineTrend'
import { CAPABILITIES, MATCH_STATUSES, MATCH_STATUSES_AWAITING_STAFF, MODERATION_REASON_LABELS } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useWorkspaceUser } from '@/hooks/useWorkspaceUser'
import { analyticsService, logService, matchService, moderationService, petService, userService } from '@/services'
import { can } from '@/utils/permissions'
import { formatDateTime, formatRelativeTime, parseDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { hasKey, t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'

/**
 * Everything the Overview shows, each figure from where it is stored:
 * all-time totals from /reports/stats, this year's flow (with last year
 * beside it) from the analytics overview, the pipeline from the queues
 * themselves, and the system's own health check. Accounts and the audit log
 * are asked for only by a level that may see them.
 */
async function loadAdminOverview(viewer) {
  const mayAccounts = can(viewer, CAPABILITIES.MANAGE_ACCOUNTS)
  const mayLogs = can(viewer, CAPABILITIES.VIEW_SECURITY_LOGS)
  const [stats, year, cases, revisions, matches, health, users, audit] = await Promise.all([
    petService.getReportStats(),
    analyticsService.getSection('overview', { range: 'year' }),
    moderationService.getCasesWithContext(),
    petService.getRevisionQueue().catch(() => []),
    matchService.getMatches().catch(() => []),
    analyticsService.getHealth(),
    mayAccounts ? userService.getUsers() : Promise.resolve(null),
    mayLogs ? logService.getAuditLog({}).catch(() => null) : Promise.resolve(null),
  ])
  return { stats, year, cases, revisions, matches, health, users, audit, mayAccounts, mayLogs }
}

const time = (value) => parseDateTime(value)?.getTime() ?? 0

/**
 * The Admin Control Center (2026-11-18): what an administrator should
 * understand or investigate now. A snapshot of the platform, the governance
 * work waiting on administrators (flags; locked accounts for a level that
 * manages accounts), the system at a glance — this year's report volume, the
 * case pipeline the coordinators are working, the health check — and recent
 * administrative activity.
 */
export function AdminOverviewPage() {
  const viewer = useWorkspaceUser()
  const load = useCallback(() => loadAdminOverview(viewer), [viewer])
  const { data, error, isLoading } = useAsync(load)

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <ControlHeader />
        <LoadingSkeleton lines={8} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <ControlHeader />
        <p role="alert" className="rounded-[1.25rem] bg-accent-soft px-5 py-4 text-fg">
          {t('admin.overview.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { stats, year, cases, revisions, matches, health, users, audit, mayAccounts, mayLogs } = data
  const open = cases.filter((item) => item.moderationCase.status === 'open')
  const locked = (users ?? []).filter((user) => user.accountStatus === 'locked')

  return (
    <div className="settle-stagger flex flex-col gap-7">
      <ControlHeader />
      <Snapshot stats={stats} metrics={year.metrics} users={users} />

      <div className="settle-stagger grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="settle-stagger flex min-w-0 flex-col gap-6">
          <GovernanceWork open={open} locked={locked} mayAccounts={mayAccounts} />
          <RecentActivity cases={cases} audit={mayLogs ? audit : null} />
        </div>
        <SystemAtAGlance
          year={year}
          pipeline={[
            { key: 'review', icon: ClipboardCheck, count: year.metrics.pending_review_now.value },
            { key: 'revisions', icon: PencilLine, count: revisions.length },
            { key: 'pairings', icon: Link2, count: matches.filter((m) => MATCH_STATUSES_AWAITING_STAFF.includes(m.status)).length },
            { key: 'suggested', icon: Link2, count: matches.filter((m) => m.status === MATCH_STATUSES.SUGGESTED).length },
            { key: 'flags', icon: Flag, count: open.length, to: '/admin/moderation' },
          ]}
          health={health}
        />
      </div>
    </div>
  )
}

/** The page's name and purpose, with the system's landscape behind it. */
function ControlHeader() {
  return (
    <header className="relative isolate flex flex-col gap-2">
      <title>{`${t('admin.shell.title')} · Paws&Found`}</title>
      <svg aria-hidden="true" viewBox="0 0 700 200" preserveAspectRatio="none" className="pointer-events-none absolute -top-16 right-0 -z-10 hidden h-44 w-[55%] md:block">
        <path d="M40 200C160 120 250 110 350 140S560 80 700 50V200Z" className="fill-seafoam/80" />
        <path d="M250 200C350 150 440 150 530 165S650 140 700 128V200Z" className="fill-seafoam-strong/70" />
        <path d="M120 170C260 150 400 175 540 150S660 120 700 118" fill="none" className="stroke-brand/25" strokeWidth="1.5" strokeDasharray="3 7" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="flex items-center gap-3 font-bold text-brand-hover">
        {t('staff.desk.brand')}
        <span aria-hidden="true" className="h-0.5 w-16 rounded-full bg-brand-deep/60" />
      </p>
      <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-brand-deep sm:text-[3rem]">
        {t('admin.shell.title')}
      </h1>
      <p className="max-w-2xl text-lg text-fg">{t('admin.overview.lead')}</p>
    </header>
  )
}

/** Change against last year in words and an arrow, or nothing to compare. */
function Change({ metric }) {
  const change = analyticsService.changeFrom(metric)
  if (change === null) return <span className="text-fg-muted">{t('admin.overview.noComparison')}</span>
  return (
    <span className={cn('font-semibold', change > 0 ? 'text-success-ink' : change < 0 ? 'text-lost' : 'text-fg-muted')}>
      {t('admin.overview.vsBefore', { change: change > 0 ? `+${change}` : String(change), previous: metric.previous })}
    </span>
  )
}

/**
 * The snapshot: one band, not four tiles. Reports in the system leads; the
 * others are what happened to them, and who joined, this year.
 */
function Snapshot({ stats, metrics, users }) {
  const items = [
    { key: 'published', icon: CheckCircle2, tone: 'bg-brand text-fg-inverted', value: metrics.published_now.value, note: t('admin.overview.publishedNote') },
    { key: 'returned', icon: Heart, tone: 'bg-accent text-fg', value: metrics.reunited.value, note: <Change metric={metrics.reunited} /> },
    users
      ? { key: 'accounts', icon: UserPlus, tone: 'bg-seafoam-strong text-brand-deep', value: users.length, note: t('admin.overview.newThisYear', { count: metrics.new_accounts.value }) }
      : { key: 'filed', icon: Activity, tone: 'bg-seafoam-strong text-brand-deep', value: metrics.filed_total.value, note: <Change metric={metrics.filed_total} /> },
  ]

  return (
    <section aria-labelledby="snapshot-heading" className="rounded-[1.75rem] bg-panel shadow-card ring-1 ring-black/5">
      <h2 id="snapshot-heading" className="sr-only">{t('admin.overview.snapshot')}</h2>
      <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-[1.2fr_1fr_1fr_1fr] xl:divide-x">
        <div className="flex items-center gap-4 p-5 sm:p-6">
          <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lost">
            <PawPrint size={26} />
          </span>
          <div>
            <p className="text-sm font-semibold text-fg-muted">{t('admin.overview.m.total')}</p>
            <p className="text-[2.6rem] leading-none font-extrabold text-fg tabular-nums">{stats.totals.total}</p>
            <p className="mt-1 text-sm text-fg-muted">{t('admin.overview.lostFound', { lost: stats.totals.lost, found: stats.totals.found })}</p>
          </div>
        </div>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.key} className="flex items-start gap-3 p-5 xl:px-4 2xl:px-6">
              <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', item.tone)}>
                <Icon size={19} />
              </span>
              <div>
                <p className="text-sm font-semibold text-fg-muted">{t(`admin.overview.m.${item.key}`)}</p>
                <p className="text-[1.75rem] leading-tight font-extrabold text-fg tabular-nums">{item.value}</p>
                <p className="text-[0.8rem] leading-snug">{item.note}</p>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/**
 * Governance work only an administrator does: flags waiting for a decision,
 * and accounts locked by failed sign-ins (a level that manages accounts).
 * Report reviews are the Pet Coordinators' and are counted in the pipeline,
 * not listed here.
 */
function GovernanceWork({ open, locked, mayAccounts }) {
  const rows = [
    ...open.map(({ moderationCase, report, reportedBy }) => ({
      key: `flag-${moderationCase.id}`,
      photo: report.photos[0]?.url,
      kind: t('admin.overview.kind.flag'),
      title: MODERATION_REASON_LABELS[moderationCase.reason],
      body: t('admin.overview.flagBody', { report: report.petName ?? t('editReport.foundReport'), name: reportedBy.fullName }),
      since: moderationCase.createdAt,
      to: '/admin/moderation',
      action: t('admin.overview.review'),
    })),
    ...locked.map((user) => ({
      key: `locked-${user.id}`,
      icon: LockKeyhole,
      kind: t('admin.overview.kind.locked'),
      title: user.fullName,
      body: t('admin.overview.lockedBody'),
      to: '/admin/users?status=locked',
      action: t('admin.overview.manage'),
    })),
  ].sort((a, b) => time(a.since) - time(b.since))
  const calm = rows.length === 0

  return (
    <section
      aria-labelledby="work-heading"
      className={cn(
        'relative isolate overflow-hidden rounded-[2rem] p-5 shadow-card sm:p-7',
        calm ? 'bg-linear-140 from-seafoam-strong to-seafoam' : 'bg-linear-140 from-accent/30 via-accent-soft to-warm-band',
      )}
    >
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className={cn('hidden size-12 shrink-0 items-center justify-center rounded-full sm:flex', calm ? 'bg-panel text-brand' : 'bg-accent text-fg')}>
          {calm ? <ShieldCheck size={24} /> : <Flag size={22} />}
        </span>
        <div>
          <h2 id="work-heading" className="text-[1.6rem] leading-tight font-bold tracking-tight text-brand-deep sm:text-[1.9rem]">
            {t('admin.overview.workTitle')}
            {!calm && <span className="ml-2 align-middle text-base font-bold text-lost tabular-nums">{rows.length}</span>}
          </h2>
          <p className="mt-1 text-fg">{calm ? t(mayAccounts ? 'admin.overview.calmAccounts' : 'admin.overview.calm') : t('admin.overview.workLead')}</p>
        </div>
      </div>

      {!calm && (
        <ul className="mt-5 flex flex-col divide-y divide-accent/25 rounded-[1.5rem] bg-panel/60 px-1 sm:px-2">
          {rows.map((row, index) => {
            const Icon = row.icon
            return (
              <li key={row.key} className="relative flex items-start gap-4 p-3 sm:items-center sm:p-4">
                {row.photo !== undefined ? (
                  <img src={row.photo ?? photoPlaceholder} alt="" loading="lazy" className="size-20 shrink-0 rounded-[1rem] bg-surface-muted object-cover object-[50%_35%] shadow-card sm:h-20 sm:w-28" />
                ) : (
                  <span aria-hidden="true" className="flex size-20 shrink-0 items-center justify-center rounded-[1rem] bg-panel text-brand ring-1 ring-border sm:w-28">
                    <Icon size={26} />
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-lost">{row.kind}</span>
                    <h3 className="mt-1 text-lg font-extrabold tracking-tight text-fg">
                      <Link to={row.to} className="after:absolute after:inset-0 focus-visible:outline-none">{row.title}</Link>
                    </h3>
                    <p className="text-sm text-fg">{row.body}</p>
                    {row.since && (
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-fg-muted">
                        <Clock3 size={13} aria-hidden="true" />
                        {t('staff.review.since', { time: formatRelativeTime(row.since) })}
                      </p>
                    )}
                  </div>
                  <span aria-hidden="true" className={cn('inline-flex shrink-0 items-center gap-1.5 self-start rounded-pill px-3.5 py-1.5 text-sm font-semibold md:self-center', index === 0 ? 'bg-accent text-fg' : 'bg-panel text-brand-deep ring-1 ring-border-strong')}>
                    {row.action}
                    <ArrowRight size={14} />
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/**
 * The deep-teal column: this year's report volume, the case pipeline the
 * coordinators are working (counted, not worked here), and the health check.
 */
function SystemAtAGlance({ year, pipeline, health }) {
  const points = year.trend.map((row) => ({ bucket: row.bucket, value: (row.lost ?? 0) + (row.found ?? 0) }))

  return (
    <section aria-labelledby="glance-heading" className="relative isolate overflow-hidden rounded-[2rem] bg-brand-deep text-fg-inverted shadow-raised">
      <div className="p-5 pb-3 sm:p-6 sm:pb-3">
        <h2 id="glance-heading" className="flex items-center gap-2 text-xl font-bold">
          <Activity size={20} className="text-seafoam" aria-hidden="true" />
          {t('admin.overview.glance')}
        </h2>
        <p className="mt-3 text-sm text-seafoam">{t('admin.overview.volume', { count: year.metrics.filed_total.value })}</p>
        <LineTrend
          tone="dark"
          className="mt-2"
          points={points}
          bucket={year.range.bucket}
          caption={t('admin.overview.volumeCaption')}
          empty={t('admin.overview.noVolume')}
        />
      </div>

      <div className="m-3 mt-0 rounded-[1.5rem] bg-panel text-fg">
        <h3 className="px-4 pt-3 text-sm font-semibold text-fg-muted">{t('admin.overview.pipeline')}</h3>
        <ul className="divide-y divide-border px-2 pb-1">
          {pipeline.map((row) => {
            const Icon = row.icon
            const inner = (
              <>
                <Icon size={17} className="shrink-0 text-brand" aria-hidden="true" />
                <span className="w-7 shrink-0 text-right text-lg font-extrabold tabular-nums">{row.count}</span>
                <span className="min-w-0 flex-1 text-sm">{t(`admin.overview.pipe.${row.key}`)}</span>
                {row.to && <ArrowRight size={15} className="shrink-0 text-fg-muted" aria-hidden="true" />}
              </>
            )
            return (
              <li key={row.key}>
                {row.to ? (
                  <Link to={row.to} className="flex min-h-11 items-center gap-3 rounded-control px-2 py-2 hover:bg-surface">{inner}</Link>
                ) : (
                  <div className="flex min-h-11 items-center gap-3 px-2 py-2">{inner}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <p className="flex items-center gap-2 px-6 pb-5 text-sm">
        <span aria-hidden="true" className={cn('size-2.5 rounded-full', health.ok ? 'bg-seafoam' : 'bg-accent')} />
        {health.ok ? t('admin.overview.healthOk') : t('admin.overview.healthDown')}
      </p>
    </section>
  )
}

/**
 * The audit events that are governance — who changed whose access, what was
 * moderated or removed, locks and failed sign-ins — not every sign-in.
 */
const GOVERNANCE = ['role_changed', 'account_suspended', 'account_reinstated', 'account_locked', 'account_unlocked',
  'moderation_resolved', 'category_changed', 'report_removed', 'login_failed']

const auditWords = (action) => (hasKey(`admin.logs.audit.${action}`) ? t(`admin.logs.audit.${action}`) : action)

/**
 * Recent administrative activity: the security record for a Super
 * Administrator; for other levels, the moderation decisions they can see.
 */
function RecentActivity({ cases, audit }) {
  const entries = audit
    ? audit.rows.filter((row) => GOVERNANCE.includes(row.action)).slice(0, 4).map((row) => ({
        key: `a${row.audit_id}`,
        title: auditWords(row.action),
        who: row.actor?.full_name ?? t('admin.logs.notSignedIn'),
        when: row.created_at,
        failed: row.outcome === 'failure',
      }))
    : cases
        .filter((item) => item.moderationCase.status !== 'open' && item.moderationCase.resolvedAt)
        .sort((a, b) => time(b.moderationCase.resolvedAt) - time(a.moderationCase.resolvedAt))
        .slice(0, 4)
        .map(({ moderationCase, report }) => ({
          key: `m${moderationCase.id}`,
          title: t(`admin.state.moderation.${moderationCase.status}`),
          who: report.petName ?? t('editReport.foundReport'),
          when: moderationCase.resolvedAt,
        }))

  return (
    <section aria-labelledby="recent-heading" className="rounded-[1.75rem] bg-panel/80 p-5 shadow-card ring-1 ring-black/5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recent-heading" className="flex items-center gap-2 text-xl font-bold text-brand-deep">
          <Clock3 size={20} aria-hidden="true" />
          {t(audit ? 'admin.overview.recentAudit' : 'admin.overview.recentModeration')}
        </h2>
        <Link to={audit ? '/admin/logs?tab=security' : '/admin/moderation'} className="inline-flex items-center gap-1.5 font-semibold text-brand-hover hover:underline">
          {t(audit ? 'admin.overview.viewAudit' : 'admin.overview.viewModeration')}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="mt-3 text-fg-muted">{t('admin.overview.noRecent')}</p>
      ) : (
        <ol className="relative mt-5 grid gap-5 sm:grid-cols-2">
                    {entries.map((entry) => (
            <li key={entry.key} className="relative flex gap-3">
              <span aria-hidden="true" className={cn('mt-1 size-3 shrink-0 rounded-full', entry.failed ? 'bg-accent' : 'bg-brand')} />
              <div className="min-w-0">
                <p className="font-semibold text-fg">{entry.title}</p>
                <p className="text-sm text-fg">{entry.who}</p>
                <p className="text-sm text-fg-muted">{formatDateTime(entry.when)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

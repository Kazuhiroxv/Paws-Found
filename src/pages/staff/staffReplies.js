import { MATCH_STATUSES, MATCH_STATUS_LABELS, NOTIFICATION_TYPES, REPORT_TYPES, speciesLabel, wasWithdrawn } from '@/constants'
import { t } from '@/i18n'
import { aiService, matchService, notificationService, petService, userService } from '@/services'

/**
 * What reporters have sent since a coordinator asked for more information.
 *
 * A reply reaches each coordinator as a `verification_requested` notification
 * on the pairing, read here from this coordinator's own notifications. That
 * type also means "a reporter asked for verification", so only notifications
 * dated at or after the pairing's updated_at count: asking for information
 * writes to the pairing (and moves that timestamp), while an answer writes
 * nothing to it. So these are exactly the answers to the question now open,
 * never an older request or an answer to an earlier question. MySQL gives
 * both timestamps as 'YYYY-MM-DD HH:MM:SS', so they compare as strings.
 */
export function repliesSinceQuestion(pairings, notifications) {
  const replies = {}
  for (const { match } of pairings) {
    if (match.status !== MATCH_STATUSES.UNDER_REVIEW) continue
    replies[match.id] = notifications.filter(
      (n) =>
        n.type === NOTIFICATION_TYPES.VERIFICATION_REQUESTED &&
        n.matchId === match.id &&
        n.createdAt >= match.updatedAt,
    )
  }
  return replies
}

/**
 * Every pairing with its two reports, and the answers received, for the Staff
 * match pages. The reports come from the one published-report list and are
 * fetched singly only when the list did not have one (it is paged at 50),
 * rather than two requests per pairing.
 */
export async function loadMatchPairs({ statuses } = {}) {
  const staff = await userService.getCurrentUser()
  const [matches, reports, notifications] = await Promise.all([
    matchService.getMatches(),
    petService.getReports(),
    notificationService.getNotifications(staff.id),
  ])
  const byId = new Map(reports.map((report) => [report.id, report]))
  const wanted = matches.filter((match) => !statuses || statuses.includes(match.status))
  const missing = [...new Set(wanted.flatMap((match) => [match.lostReportId, match.foundReportId]))].filter((id) => !byId.has(id))
  const fetched = await Promise.all(missing.map((id) => petService.getReportById(id).catch(() => null)))
  for (const report of fetched) if (report) byId.set(report.id, report)

  const pairs = wanted
    .map((match) => ({ match, lostReport: byId.get(match.lostReportId), foundReport: byId.get(match.foundReportId) }))
    .filter((pair) => pair.lostReport && pair.foundReport)
  return { staff, pairs, replies: repliesSinceQuestion(pairs, notifications) }
}

/**
 * Whose move a pairing is, from its stored status and the answers received:
 * the words the Staff match pages use, so the queue and the workbench agree.
 */
export function whoseMove(match, answers = []) {
  switch (match.status) {
    case MATCH_STATUSES.SUGGESTED:
      return 'reporters'
    case MATCH_STATUSES.VERIFICATION_REQUESTED:
      return 'coordinator'
    case MATCH_STATUSES.UNDER_REVIEW:
      return answers.length > 0 ? 'answered' : 'awaitingAnswer'
    case MATCH_STATUSES.CONFIRMED:
      return 'complete'
    default:
      return 'closed'
  }
}

/** The stage, said once, in words: one per stored status. */
export function stageLabel(match, lost, found) {
  if (wasWithdrawn(match.status, lost, found)) return t('matching.withdrawn')
  switch (match.status) {
    case MATCH_STATUSES.UNDER_REVIEW:
      return t('matching.moreInfoRequested')
    case MATCH_STATUSES.REJECTED:
      return t('matching.ruledOutCoordinator')
    case MATCH_STATUSES.DISMISSED:
      return t('matching.ruledOutReporter')
    default:
      return MATCH_STATUS_LABELS[match.status]
  }
}

export const MOVE_DOTS = {
  coordinator: 'bg-accent',
  answered: 'bg-accent',
  reporters: 'bg-brand',
  awaitingAnswer: 'bg-brand',
  complete: 'bg-success',
  closed: 'bg-border-strong',
}


/**
 * One pairing, the two reports, their visual similarity where the visual
 * comparison has one, and the replies received. Visual similarity is asked
 * for here — once, for this pairing — never for a whole queue.
 */
export async function loadMatchCase(id, { withVisual }) {
  const [staff, match] = await Promise.all([userService.getCurrentUser(), matchService.getMatchById(id)])
  const [lost, found, notifications, visual] = await Promise.all([
    petService.getReportById(match.lostReportId),
    petService.getReportById(match.foundReportId),
    notificationService.getNotifications(staff.id),
    withVisual
      ? aiService
          .getVisualMatches(match.lostReportId)
          .then((reply) => (reply?.candidates ?? []).find((candidate) => String(candidate.report_id) === String(match.foundReportId)) ?? null)
          .catch(() => null)
      : null,
  ])
  const replies = repliesSinceQuestion([{ match }], notifications)[match.id] ?? []
  return { staff, match, lost, found, visual, replies }
}

/** "Milo ↔ Found dog", as plain text for a page title. */
export function pairTitle(lost, found) {
  const side = (report) =>
    report.petName ??
    t(report.reportType === REPORT_TYPES.FOUND ? 'matching.sideFound' : 'matching.sideLost', {
      species: speciesLabel(report.species).toLowerCase(),
    })
  return `${side(lost)} ↔ ${side(found)}`
}

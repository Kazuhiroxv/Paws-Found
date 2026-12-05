import { t, tList } from '@/i18n'

/**
 * The Help page as passages for the Help assistant: every section and every
 * question, in the language showing, each with an id and the anchor it lives
 * at. The assistant is only ever shown these (see api/help_assistant.php).
 *
 * `fill` replaces the {name} and {email} placeholders the account text uses.
 */
export function helpPassages(fill = (text) => text) {
  const r = (key) => t(`help.reporting.${key}`)
  const passages = [
    { id: 'reporting-lost', href: '#reporting', title: `${r('title')}: ${r('lostTitle')}`, text: r('lostBody') },
    { id: 'reporting-found', href: '#reporting', title: `${r('title')}: ${r('foundTitle')}`, text: r('foundBody') },
    { id: 'reporting-photo', href: '#reporting', title: r('photoTitle'), text: tList('help.reporting.photoTips').join(' ') },
    { id: 'reporting-location', href: '#reporting', title: r('locationTitle'), text: r('locationBody') },
    { id: 'reporting-review', href: '#reporting', title: r('reviewTitle'), text: r('reviewBody') },
    { id: 'reporting-revisions', href: '#reporting', title: r('revisionsTitle'), text: r('revisionsBody') },
    { id: 'reporting-drafts', href: '#reporting', title: r('draftsTitle'), text: r('draftsBody') },
    ...['score', 'visual', 'possible'].map((key) => ({
      id: `matches-${key}`,
      href: '#matches',
      title: t(`help.matches.${key}Title`),
      text: t(`help.matches.${key}Body`),
    })),
    { id: 'matches-next', href: '#matches', title: t('help.matches.nextTitle'), text: t('help.matches.nextBody') },
    ...['proof', 'who'].map((key) => ({
      id: `verification-${key}`,
      href: '#verification',
      title: t(`help.verification.${key}Title`),
      text: t(`help.verification.${key}Body`),
    })),
    ...['public', 'daylight', 'holdBack', 'onPlatform'].map((key) => ({
      id: `safety-${key.toLowerCase()}`,
      href: '#safety',
      title: t(`help.safety.rules.${key}`),
      text: t(`help.safety.rules.${key}Body`),
    })),
    { id: 'safety-custody', href: '#safety', title: t('help.safety.title'), text: t('help.safety.custody') },
    { id: 'privacy-facts', href: '#privacy', title: t('help.privacy.title'), text: tList('help.privacy.facts').join(' ') },
    { id: 'privacy-flag', href: '#privacy', title: t('help.privacy.flagTitle'), text: t('help.privacy.flagBody') },
    { id: 'account-locked', href: '#account', title: t('help.account.lockedTitle'), text: fill(t('help.account.lockedBody')) },
    { id: 'account-reports', href: '#account', title: t('help.account.reportsTitle'), text: t('help.account.reportsBody') },
    { id: 'account-password', href: '#account', title: t('help.account.passwordTitle'), text: t('help.account.passwordBody') },
  ]
  for (const group of ['reporting', 'matches', 'general']) {
    tList(`help.faq.groups.${group}.faqs`).forEach((faq, index) => {
      passages.push({ id: `faq-${group}-${index}`, href: `#faq-${group}`, title: faq.q, text: fill(faq.a) })
    })
  }
  return passages
}

// Words that carry no meaning for matching, in English and Filipino.
const STOP = new Set(
  'a an the is are was were be to of in on at for and or but if it its my me i you your we our do does did can could how what when where why who which this that with from by as not no ba ang ng sa na ko mo ako ikaw ka si ni kung paano ano saan kailan bakit mga may ay po ito iyan iyon pet pets alaga hayop'.split(
    ' ',
  ),
)

// A few everyday words people ask with that Help writes differently. Kept
// short on purpose: each line is a pair a student can point at.
const SAME = {
  prove: 'proof', proving: 'proof', patunayan: 'proof', patunay: 'proof',
  mine: 'owner', own: 'owner', ownership: 'owner', 'ari': 'owner',
  delete: 'remove', erase: 'remove', burahin: 'remove',
  picture: 'photo', pictures: 'photo', pic: 'photo', larawan: 'photo', litrato: 'photo',
  safe: 'safety', meet: 'meeting', meetup: 'meeting',
}

const words = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !STOP.has(word))
    .map((word) => SAME[word] ?? word)

/**
 * The passages closest to a question, best first: how many of the question's
 * words each passage has, with words in the title counting double, and a
 * shared word stem (the first five letters) counting half. Plain word overlap,
 * no AI, so it works in every mode and a student can explain it in a line.
 */
export function closestPassages(question, passages, limit = 5) {
  const asked = [...new Set(words(question))]
  if (asked.length === 0) return []
  const stem = (word) => word.slice(0, 5)
  return passages
    .map((passage) => {
      const title = new Set(words(passage.title))
      const body = new Set(words(passage.text))
      const stems = new Set([...title, ...body].map(stem))
      let score = 0
      for (const word of asked) {
        if (title.has(word)) score += 2
        else if (body.has(word)) score += 1
        else if (stems.has(stem(word))) score += 0.5
      }
      return { passage, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.passage)
}

/**
 * What a message to the Paws&Found assistant is asking for (V2, 3 Dec 2026).
 *
 * Plain word lists in English and Filipino, so the routing can be explained
 * in a line and tested: the assistant never guesses with AI which part of the
 * site a person meant. AI only writes answers where it already does, in the
 * Help assistant and search by meaning (live mode).
 *
 *   status   "what's happening with my report?"  → the person's own cases
 *   lost     "I lost my dog"                      → report a lost pet, or search
 *   found    "I found a cat"                      → report a found pet
 *   search   a pet described                      → search by meaning → Explore
 *   help     anything else                        → the Help assistant
 */
const has = (text, words) => words.some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text))

const STATUS = ['my report', 'my reports', 'status', 'update', 'updates', 'any news', 'ano na', 'kumusta', 'balita', 'report ko', 'aking report']
const LOST = ['i lost', 'lost my', 'is missing', 'went missing', 'nawala', 'nawawala ang', 'hinahanap ko']
const FOUND = ['i found', 'found a', 'i saw a', 'nakita ko', 'napulot ko', 'may nakita']
const PET = ['dog', 'dogs', 'puppy', 'cat', 'cats', 'kitten', 'aso', 'asong', 'pusa', 'pusang', 'tuta', 'kuting', 'bird', 'ibon', 'rabbit']
const QUESTION = ['how', 'what', 'why', 'when', 'where', 'can i', 'do i', 'paano', 'ano', 'bakit', 'kailan', 'saan', 'pwede']

/** One of 'status' | 'lost' | 'found' | 'search' | 'help' | 'empty'. */
export function intentOf(message) {
  const text = ` ${String(message ?? '').toLowerCase().replace(/\s+/g, ' ').trim()} `
  if (!text.trim()) return 'empty'
  if (has(text, STATUS)) return 'status'
  if (has(text, LOST)) return 'lost'
  if (has(text, FOUND)) return 'found'
  // A pet described, and not asked about: a search.
  if (has(text, PET) && !has(text, QUESTION)) return 'search'
  return 'help'
}

/** Explore's address for a set of filters from search by meaning. */
export function exploreLink(filters) {
  const params = new URLSearchParams()
  const set = (key, value) => value && params.set(key, value)
  set('type', filters.report_type)
  set('species', filters.species)
  set('size', filters.size)
  set('colour', filters.color)
  set('city', filters.city)
  set('q', filters.keyword)
  const query = params.toString()
  return query ? `/explore?${query}` : '/explore'
}

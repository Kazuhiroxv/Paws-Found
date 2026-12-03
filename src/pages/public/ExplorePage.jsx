import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Columns2,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import emptyReportsImage from '@/assets/empty-no-reports.png'
import aspinImage from '@/assets/img-032-explore-aspin.webp'
import catImage from '@/assets/img-032-explore-cat.webp'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Container, EmptyState, LoadingSkeleton, Modal } from '@/components/ui'
import { Pagination } from '@/components/Pagination'
import { ExploreMap } from '@/components/LazyMaps'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { StatusBadge } from '@/components/StatusBadge'
import { FilterPanel } from '@/components/FilterPanel'
import { ActiveFilters } from '@/components/ActiveFilters'
import { PrintReportList } from '@/components/PrintReportList'
import { PET_SEX_LABELS, PET_SIZE_LABELS, REPORT_STATUSES, REPORT_TYPE_LABELS, colourLabel, speciesLabel } from '@/constants'
import { describeFilters } from '@/utils/filterDescriptions'
import { datePresetOf, daysAgoAsInputValue, formatCardDate } from '@/utils/date'
import { hasCoordinates } from '@/utils/location'
import { cn } from '@/utils/cn'
import { errorText } from '@/i18n/apiErrors'
import { useAsync } from '@/hooks/useAsync'
import { aiService, categoryService, petService, referenceService } from '@/services'
import { useAiMode } from '@/hooks/useAiMode'
import { MeaningButton, MeaningNotice } from './ExploreMeaning'
import { ExploreAlert } from './ExploreAlert'
import { t } from '@/i18n'
import { Rich } from '@/i18n/Rich'
import { useCountUp } from '@/hooks/useCountUp'
import { motionAllowed } from '@/hooks/useMotion'

/**
 * Explore reports (UI-1B, 2026-11-08), built to Kyle and Elara's Explore
 * mockup: a search workspace rather than a catalogue under a form.
 *
 *   header      a pale seafoam band: title, one large search, the active
 *               filters as chips, quick Lost / Found / Dog / Cat chips
 *   toolbar     the count, sort, print, and Grid / Split / Map
 *   workspace   filters in a rail (a sheet below lg), the report cards, and
 *               in Split the map beside them: pointing at a card raises its
 *               pin, choosing a pin brings its card into view
 *
 * What did not change: the filters and what they search, the sort options,
 * paging by the database, reading ?q / ?type / ?species / ?city once on
 * arrival, Print / Save as PDF, the "/" shortcut, and the location privacy
 * (the API sends coordinates already snapped to a ~400 m grid). There is no
 * "Search this area": the API has no search by map bounds, so the button
 * would be a pretence (docs/v2/UI-BACKLOG.md).
 */

/** Every filter, empty. Also the shape used to detect "nothing is filtered". */
const EMPTY_FILTERS = {
  text: '',
  reportType: '',
  species: '',
  size: '',
  color: '',
  // The place lists (Correction 3), by PSGC code.
  areaCode: '',
  cityCode: '',
  // A city named in a link (?city=Makati); there is no box for it any more.
  city: '',
  status: '',
  dateFrom: '',
  dateTo: '',
}

/** Cards per page in Grid and Split: twelve divides into two, three or four columns. */
const PAGE_SIZE = 12

/**
 * The Map view draws every matching report rather than one page, so it asks
 * for the largest page the API allows (MAX_PAGE_SIZE, 50).
 */
const MAP_RESULT_LIMIT = 50

/** At most this many pages of 50 go on one printout (1,000 reports). */
const PRINT_PAGE_LIMIT = 20

const loadActiveCategories = () => categoryService.getActiveCategories()
const loadColours = () => referenceService.getColours()
const loadAreas = () => referenceService.getAreas()

/** Split needs the width of a laptop; below it the view is the grid. */
const WIDE = '(min-width: 64rem)'

/**
 * What the place chip says: "Province: Cebu" for one of PSA's provinces, and
 * the name alone for Metro Manila or the Special Geographic Area, which are
 * not provinces (Correction 3A).
 */
function chipForArea(area) {
  if (!area) return undefined
  return area.type === 'province' ? t('explore.province', { name: area.name }) : area.name
}

/**
 * The search placeholder, sized to the field: the full hint from 640px, a
 * shorter one on phones. A key, not the words: read when shown, in the
 * language showing. No "markings" in the hint: a guest's search does not
 * look in them.
 */
const PLACEHOLDERS = [
  ['(min-width: 640px)', 'explore.placeholderWide'],
  ['(min-width: 360px)', 'explore.placeholderMedium'],
]
const PLACEHOLDER_NARROWEST = 'explore.placeholderNarrow'

function currentPlaceholder() {
  const match = PLACEHOLDERS.find(([query]) => window.matchMedia(query).matches)
  return match ? match[1] : PLACEHOLDER_NARROWEST
}

function useSearchPlaceholder() {
  const [placeholder, setPlaceholder] = useState(currentPlaceholder)

  useEffect(() => {
    const queries = PLACEHOLDERS.map(([query]) => window.matchMedia(query))
    const update = () => setPlaceholder(currentPlaceholder())
    queries.forEach((query) => query.addEventListener('change', update))
    return () => queries.forEach((query) => query.removeEventListener('change', update))
  }, [])

  return placeholder
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])

  return matches
}

export function ExplorePage({ role }) {
  // The homepage search hands off through the URL, so a search can also be
  // shared or bookmarked. Read once on arrival: after that the page owns its
  // own filter state and does not fight the address bar.
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState(() => ({
    ...EMPTY_FILTERS,
    text: searchParams.get('q') ?? '',
    reportType: searchParams.get('type') ?? '',
    species: searchParams.get('species') ?? '',
    city: searchParams.get('city') ?? '',
    // From the assistant (D17): a search it read, handed over whole.
    size: searchParams.get('size') ?? '',
    color: searchParams.get('colour') ?? '',
  }))
  const [searchDraft, setSearchDraft] = useState(() => searchParams.get('q') ?? '')
  const searchRef = useRef(null)
  const placeholder = useSearchPlaceholder()
  const isWide = useMediaQuery(WIDE)

  // "/" puts the cursor in the search box, unless you are already typing
  // somewhere. People come back to this page repeatedly while a pet is
  // missing, and reaching for the mouse each time is the slow way.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      event.preventDefault()
      searchRef.current?.focus()
      searchRef.current?.select()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  // Split by default, as in the mockup: the photographs and where they are,
  // side by side. Below lg there is no room for both, so it shows as Grid.
  const [view, setView] = useState('split')
  const shownView = view === 'split' && !isWide ? 'grid' : view
  const isMapView = shownView === 'map'

  // Re-runs whenever a filter, the sort or the page changes, with no reload.
  // Paging is done by the database (LIMIT/OFFSET). The Map view is the
  // exception: it needs every pin, so it asks for one large page instead.
  const loadReports = useCallback(
    () =>
      petService.getReportsPage({
        ...filters,
        sort,
        page: isMapView ? 1 : page,
        perPage: isMapView ? MAP_RESULT_LIMIT : PAGE_SIZE,
      }),
    [filters, sort, page, isMapView],
  )
  const { data, error, isLoading } = useAsync(loadReports)

  const reports = data?.reports
  const total = data?.total ?? 0
  const [countRef, shownTotal] = useCountUp(data ? total : null, 700)
  const totalPages = data?.totalPages ?? 1
  const { data: categories } = useAsync(loadActiveCategories)

  const speciesOptions = (categories ?? []).map((category) => ({
    value: category.id,
    label: speciesLabel(category.id, category.label),
  }))

  // Print / Save as PDF (Correction 7). Every matching report, not only this
  // page of cards: the same search, the same order, in the API's largest pages.
  const [printRows, setPrintRows] = useState(null)
  const [isPreparingPrint, setIsPreparingPrint] = useState(false)
  const [printError, setPrintError] = useState(null)
  const endPrint = useCallback(() => setPrintRows(null), [])
  const preparePrint = async () => {
    setIsPreparingPrint(true)
    setPrintError(null)
    try {
      const rows = []
      for (let next = 1, pages = 1; next <= pages && next <= PRINT_PAGE_LIMIT; next += 1) {
        const result = await petService.getReportsPage({ ...filters, sort, page: next, perPage: MAP_RESULT_LIMIT })
        rows.push(...result.reports)
        pages = result.totalPages
      }
      setPrintRows(rows)
    } catch (caught) {
      setPrintError(caught)
    } finally {
      setIsPreparingPrint(false)
    }
  }

  // The colour and place lists come from the database, like the report form's.
  const { data: colours } = useAsync(loadColours)
  const { data: areas } = useAsync(loadAreas)
  const loadCities = useCallback(() => referenceService.getCities(filters.areaCode), [filters.areaCode])
  const { data: cities } = useAsync(loadCities)
  const listOptions = {
    colourOptions: (colours ?? []).map((colour) => ({ value: colour.name, label: colour.name })),
    areaOptions: (areas ?? []).map((area) => ({ value: area.code, label: area.name })),
    cityOptions: (cities ?? []).map((city) => ({ value: city.code, label: city.name })),
  }
  // What the chips (and the printout) say: a name, never a code; a preset
  // ("Last 30 days"), never a bare start date it stands for.
  const preset = datePresetOf(filters.dateFrom, filters.dateTo)
  const filterNames = {
    areaCode: chipForArea(areas?.find((area) => area.code === filters.areaCode)),
    cityCode: cities?.find((city) => city.code === filters.cityCode)?.name,
    dateFrom: typeof preset === 'number' ? t(`filters.last${preset}`) : undefined,
  }

  const activeFilterCount = useMemo(() => Object.values(filters).filter((value) => value !== '').length, [filters])
  const hasActiveFilters = activeFilterCount > 0

  const changeFilter = useCallback((field, value) => {
    // A city belongs to one area, so a new (or no) area clears it.
    setFilters((current) =>
      field === 'areaCode' ? { ...current, areaCode: value, cityCode: '' } : { ...current, [field]: value },
    )
    setPage(1) // A new filter means a new result set: start again.
  }, [])

  const clearFields = (...fields) => {
    setFilters((current) => ({ ...current, ...Object.fromEntries(fields.map((field) => [field, ''])) }))
    if (fields.includes('text')) setSearchDraft('')
    setPage(1)
  }

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setSearchDraft('')
    setPage(1)
  }

  const removeFilter = (field) => {
    if (field === 'text') setSearchDraft('')
    changeFilter(field, '')
  }

  const changeSort = (value) => {
    setSort(value)
    setPage(1) // Page 3 of one ordering is not page 3 of another.
  }

  // Search by meaning: the sentence in the box becomes the page's own filters
  // (api/search_assistant.php). Undo puts back the filters from before.
  const aiMode = useAiMode()
  const [meaning, setMeaning] = useState(null)
  const readMeaning = async () => {
    const sentence = searchDraft.trim()
    if (!sentence) {
      setMeaning({ status: 'empty' })
      searchRef.current?.focus()
      return
    }
    setMeaning({ status: 'reading', sentence })
    try {
      const { basis, filters: read } = await aiService.searchByMeaning(sentence)
      const next = {
        ...EMPTY_FILTERS,
        reportType: read.report_type ?? '',
        species: read.species ?? '',
        size: read.size ?? '',
        color: read.color ?? '',
        city: read.city ?? '',
        dateFrom: read.within_days ? daysAgoAsInputValue(read.within_days) : '',
        text: read.keyword ?? '',
      }
      if (Object.values(next).every((value) => value === '')) {
        setMeaning({ status: 'none', sentence })
        return
      }
      setMeaning({ status: 'done', sentence, basis, canUndo: true, previous: { filters, draft: searchDraft } })
      setFilters(next)
      setSearchDraft(next.text)
      setPage(1)
    } catch {
      setMeaning({ status: 'error', sentence })
    }
  }
  const undoMeaning = () => {
    if (meaning?.previous) {
      setFilters(meaning.previous.filters)
      setSearchDraft(meaning.previous.draft)
      setPage(1)
    }
    setMeaning(null)
  }

  const submitSearch = (event) => {
    event.preventDefault()
    changeFilter('text', searchDraft.trim())
  }

  const visibleReports = useMemo(() => reports ?? [], [reports])
  // The Map view draws every pin but shows the cards twelve at a time. The
  // count starts again whenever the filters or the sort change.
  const shownKey = JSON.stringify([filters, sort])
  const [mapShown, setMapShown] = useState({ key: '', count: PAGE_SIZE })
  const mapLimit = mapShown.key === shownKey ? mapShown.count : PAGE_SIZE
  const cardReports = isMapView ? visibleReports.slice(0, mapLimit) : visibleReports
  const moreOnMap = isMapView ? visibleReports.length - cardReports.length : 0
  const unpinnedCount = visibleReports.filter((report) => !hasCoordinates(report)).length

  // Card <-> map. `pointedId` follows hover and keyboard focus on a card;
  // `chosenId` is the last pin chosen. The map raises whichever is current.
  const [pointedId, setPointedId] = useState(null)
  const [chosenId, setChosenId] = useState(null)
  const highlightedId = pointedId ?? chosenId
  const cardRefs = useRef(new Map())
  const choosePin = useCallback((id) => {
    setChosenId(id)
    cardRefs.current.get(id)?.scrollIntoView({ behavior: 'auto', block: 'nearest' })
  }, [])

  // Moving to another page leaves you at the bottom of the previous one, so
  // put the top of the results back in view (instant: nothing to watch on the
  // way past a list already read), but not on the first render.
  const resultsRef = useRef(null)
  const loadedPage = data?.page
  const hasPaged = useRef(false)

  useEffect(() => {
    if (loadedPage === undefined) return
    if (!hasPaged.current) {
      hasPaged.current = true
      return
    }
    resultsRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [loadedPage])

  const viewOptions = [
    { id: 'grid', label: t('explore.grid'), icon: LayoutGrid, wideOnly: false },
    { id: 'split', label: t('explore.split'), icon: Columns2, wideOnly: true },
    { id: 'map', label: t('explore.map'), icon: MapIcon, wideOnly: false },
  ]

  // The pin chosen on the Map view, shown as a preview card over the map.
  const chosenReport = isMapView ? visibleReports.find((report) => report.id === chosenId) ?? null : null

  // No results: the newest reports overall, clearly labelled as outside the
  // filters. Never presented as matches. Only fetched when it is needed.
  const showRecentOutside = !isLoading && !error && hasActiveFilters && visibleReports.length === 0
  const loadRecentOutside = useCallback(
    () => (showRecentOutside ? petService.getReportsPage({ sort: 'newest', page: 1, perPage: 3 }) : Promise.resolve(null)),
    [showRecentOutside],
  )
  const { data: recentOutside } = useAsync(loadRecentOutside)

  return (
    <div className="-mt-8 flex flex-col">
      <title>{`${t('explore.title')} · Paws&Found`}</title>

      {/* ---------------------------------------------------------- header */}
      {/* Explore Search Constellation (2026-11-16, Kyle and Elara). The band
          is identity-bearing, so it may be expressive; the results below stay
          quiet. Home owns the journey-home story (the pair, the route, the
          house); Explore shows a search in progress: three animals found at
          different places in one search field, radar rings, contour lines and
          approximate Lost / Found observations. The search stays the strongest
          control. Decorative throughout, hidden from assistive technology. */}
      <section className="relative isolate overflow-hidden bg-seafoam">
        <SearchConstellation />

        <Container className="flex max-w-[92rem]! flex-col gap-4 pt-5 pb-5 sm:pt-8 sm:pb-7 md:pr-56 lg:pt-9 lg:pr-8 lg:pb-10">
          <div className="lg:max-w-[52%]">
            <h1 className="text-section leading-tight font-bold tracking-tight text-fg sm:text-title">{t('explore.title')}</h1>
            <p className="mt-1 text-fg-muted sm:text-lg">
              <Rich k="explore.tagline" tags={{ b: (text) => text }} />
            </p>
          </div>

          {/* One search surface: the field and its button. */}
          <form
            onSubmit={submitSearch}
            className="flex max-w-3xl items-center gap-2 rounded-control bg-panel p-1.5 pl-3.5 shadow-card ring-1 ring-border-strong lg:max-w-[52%] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-brand"
          >
            <label htmlFor="explore-search" className="sr-only">
              {t('explore.searchLabel')}
            </label>
            <Search size={20} className="shrink-0 text-fg-muted" aria-hidden="true" />
            <input
              id="explore-search"
              ref={searchRef}
              type="search"
              aria-keyshortcuts="/"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={t(placeholder)}
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus-visible:outline-none"
            />
            {aiMode !== 'off' && <MeaningButton reading={meaning?.status === 'reading'} onClick={readMeaning} />}
            <Button type="submit" className="h-11 shrink-0 px-5 sm:px-7">
              {t('explore.search')}
            </Button>
          </form>
          <MeaningNotice state={meaning} onUndo={undoMeaning} onDismiss={() => setMeaning(null)} />

          <QuickFilters filters={filters} onChange={changeFilter} categories={categories} />
        </Container>
      </section>

      {/* ------------------------------------------------------- workspace */}
      <Container className="flex max-w-[92rem]! flex-col gap-4 pt-4 pb-10 sm:pt-6 sm:pb-14">
        {/* Toolbar: the count, then the controls. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {/* The results' heading (the cards are its h3s), announced when it changes. */}
          <h2 className="text-xl font-extrabold tracking-tight text-brand-deep sm:text-[1.75rem]" aria-live="polite">
            {isLoading ? (
              t('explore.searching')
            ) : (
              <>
                {/* Read once, as the final figure; the counting digits are for the eye only. */}
                <span className="sr-only">{t('explore.reportsCount', { count: total })}</span>
                <span ref={countRef} aria-hidden="true">{t('explore.reportsCount', { count: shownTotal })}</span>
              </>
            )}
          </h2>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setIsFilterDialogOpen(true)}>
              <SlidersHorizontal size={16} aria-hidden="true" />
              {t('filters.title')}
              {activeFilterCount > 0 && (
                <span className="ml-0.5 rounded-pill bg-brand px-1.5 text-xs text-fg-inverted">{activeFilterCount}</span>
              )}
            </Button>

            <label htmlFor="explore-sort" className="sr-only">
              {t('explore.sortLabel')}
            </label>
            <select
              id="explore-sort"
              value={sort}
              onChange={(event) => changeSort(event.target.value)}
              className="h-9 rounded-control border border-border-strong bg-panel px-2.5 text-sm font-semibold text-fg pointer-coarse:h-11"
            >
              <option value="newest">{t('explore.newest')}</option>
              <option value="oldest">{t('explore.oldest')}</option>
            </select>

            {/* Correction 7: the browser's own print dialog, which offers Save as PDF. */}
            <Button
              variant="secondary"
              size="sm"
              onClick={preparePrint}
              isLoading={isPreparingPrint}
              disabled={isLoading || total === 0}
              data-print-trigger=""
              aria-label={t('print.button')}
            >
              <Printer size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t('print.button')}</span>
            </Button>

            <div className="flex rounded-control bg-surface-muted p-1" role="group" aria-label={t('explore.view')}>
              {viewOptions.map((option) => {
                const Icon = option.icon
                const chosen = shownView === option.id

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setView(option.id)}
                    aria-pressed={chosen}
                    className={cn(
                      // Split needs a laptop's width, so below lg it is not offered at all.
                      option.wideOnly ? 'hidden lg:inline-flex' : 'inline-flex',
                      'items-center gap-1.5 rounded-control px-2 py-1 text-sm sm:px-2.5 transition-colors pointer-coarse:min-h-11',
                      chosen ? 'bg-panel font-semibold text-fg shadow-card' : 'text-fg-muted hover:text-fg',
                    )}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {/* Icon-only on a phone, so the toolbar stays on one line;
                        the name is still read out. */}
                    <span className="sr-only sm:not-sr-only">{option.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <ActiveFilters filters={filters} names={filterNames} onRemove={removeFilter} onClearAll={clearFilters} />
        <ExploreAlert filters={filters} />

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-0">
          {/* Filters: a flat rail on a laptop, a sheet below it. */}
          <aside className="hidden lg:block lg:w-[16.5rem] lg:shrink-0">
            <FilterPanel
              filters={filters}
              onChange={changeFilter}
              onClear={clearFilters}
              hasActiveFilters={hasActiveFilters}
              speciesOptions={speciesOptions}
              {...listOptions}
            />
          </aside>

          <div ref={resultsRef} className="flex min-w-0 flex-1 scroll-mt-24 flex-col gap-5 lg:px-6">
            {error && (
              <p role="alert" className="text-sm text-danger">
                {t('explore.failed', { message: errorText(error) })}
              </p>
            )}
            {printError && (
              <p role="alert" className="text-sm text-danger">
                {t('print.failed', { message: errorText(printError) })}
              </p>
            )}

            {isLoading && (
              <div className={cn('grid gap-5 sm:grid-cols-2', shownView === 'grid' && 'xl:grid-cols-3')} aria-busy="true">
                <span className="sr-only">{t('explore.loading')}</span>
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="rounded-card bg-panel ring-1 ring-border">
                    <LoadingSkeleton className="aspect-4/3 w-full rounded-t-card rounded-b-none" />
                    <div className="p-4">
                      <LoadingSkeleton lines={3} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isLoading && !error && visibleReports.length === 0 && (
              <NoResults
                filters={filters}
                hasActiveFilters={hasActiveFilters}
                onClear={clearFields}
                onClearAll={clearFilters}
                recent={recentOutside?.reports ?? []}
              />
            )}

            {/* Map view: the map first, as tall as the screen allows, with a
                preview of the chosen pin; the cards continue underneath. */}
            {!isLoading && !error && visibleReports.length > 0 && isMapView && (
              <>
                <div className="relative">
                  <ExploreMap
                    reports={visibleReports}
                    guest={!role}
                    highlightedId={highlightedId}
                    onSelect={choosePin}
                    popups={false}
                    height="h-[calc(100dvh-13rem)] min-h-[22rem] max-h-[44rem]"
                  />
                  {chosenReport && <MapPreview report={chosenReport} onClose={() => setChosenId(null)} />}
                </div>
                {unpinnedCount > 0 && (
                  <p className="-mt-1 text-sm text-fg-muted">
                    {t('explore.unpinned', { count: unpinnedCount, total: visibleReports.length })}
                  </p>
                )}
              </>
            )}

            {!isLoading && !error && visibleReports.length > 0 && (
              <>
                {/* Cards share four row tracks (photo, header, details,
                    footer) through subgrid, so a row of cards lines up even
                    when one name or place runs longer (Modern Web Guidance:
                    css-layout, card). */}
                <ul
                  key={cardReports.map((report) => report.id).join(',')}
                  className={cn(
                    'card-rise grid gap-x-4 sm:grid-cols-2 lg:gap-x-5',
                    // Split beside the rail and the map: one column on a small
                    // laptop, two from xl, so a card never drops below ~15rem.
                    shownView === 'split' ? 'lg:grid-cols-1 xl:grid-cols-2' : 'xl:grid-cols-3 2xl:grid-cols-4',
                  )}
                >
                  {cardReports.map((report) => (
                    <li
                      key={report.id}
                      ref={(element) => {
                        if (element) cardRefs.current.set(report.id, element)
                        else cardRefs.current.delete(report.id)
                      }}
                      className="row-span-4 mb-5 grid min-w-0 scroll-mt-24 grid-cols-1 grid-rows-subgrid"
                    >
                      <ExploreCard
                        report={report}
                        highlighted={shownView !== 'grid' && report.id === highlightedId}
                        onPoint={setPointedId}
                      />
                    </li>
                  ))}
                </ul>

                {moreOnMap > 0 && (
                  <div className="flex flex-col items-center gap-2">
                    <p role="status" className="text-sm text-fg-muted">
                      {t('explore.mapShowing', { shown: cardReports.length, total: visibleReports.length })}
                    </p>
                    <Button variant="secondary" onClick={() => setMapShown({ key: shownKey, count: mapLimit + PAGE_SIZE })}>
                      {t('explore.showMore', { count: Math.min(PAGE_SIZE, moreOnMap) })}
                    </Button>
                  </div>
                )}

                {!isMapView && totalPages > 1 && (
                  <div className="flex flex-col items-center gap-3">
                    {/* Announced: after a page number, the count is what confirms the list moved. */}
                    <p role="status" className="text-sm text-fg-muted">
                      {t('explore.showing', {
                        from: (page - 1) * PAGE_SIZE + 1,
                        to: (page - 1) * PAGE_SIZE + visibleReports.length,
                        total,
                        page,
                        pages: totalPages,
                      })}
                    </p>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Split: the map beside the cards, the same page of reports, holding
              its place while they scroll. The map is the surface: one frame.
              With no results there is nothing to map, so the column is not
              drawn and the empty state takes the width. */}
          {shownView === 'split' && !error && (isLoading || visibleReports.length > 0) && (
            <div className="hidden lg:sticky lg:top-20 lg:block lg:w-[40%] lg:shrink-0">
              {isLoading ? (
                <LoadingSkeleton className="h-[calc(100vh-7rem)] max-h-[48rem] min-h-[26rem] w-full rounded-card" />
              ) : (
                <ExploreMap
                  reports={visibleReports}
                  guest={!role}
                  highlightedId={highlightedId}
                  onSelect={choosePin}
                  height="h-[calc(100vh-7rem)] max-h-[48rem] min-h-[26rem]"
                />
              )}
            </div>
          )}
        </div>
      </Container>

      {/* A sheet from the bottom edge on phones and tablets: its title and
          Reset stay at the top, "Show N reports" at the bottom. */}
      <Modal
        isOpen={isFilterDialogOpen}
        onClose={() => setIsFilterDialogOpen(false)}
        placement="sheet"
        title={t('filters.title')}
        headerAction={
          hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {t('filters.clearAll')}
            </Button>
          )
        }
        footer={
          <Button fullWidth onClick={() => setIsFilterDialogOpen(false)}>
            {t('explore.showResults', { count: total })}
          </Button>
        }
      >
        <FilterPanel
          filters={filters}
          onChange={changeFilter}
          onClear={clearFilters}
          hasActiveFilters={hasActiveFilters}
          speciesOptions={speciesOptions}
          showTitle={false}
          framed={false}
          {...listOptions}
        />
      </Modal>

      {printRows && (
        <PrintReportList
          title={t('print.exploreTitle')}
          filters={[...describeFilters(filters, filterNames), t('print.sortedBy', { sort: t(`explore.${sort}`) })]}
          reports={printRows}
          onDone={endPrint}
        />
      )}
    </div>
  )
}

/**
 * The two questions asked first, one tap each: lost or found, dog or cat.
 * Toggles: pressed shows a check as well as the fill, so the state never rests
 * on colour. A second tap clears it. Scrolls sideways on a phone rather than
 * wrapping to a second line.
 */
function QuickFilters({ filters, onChange, categories }) {
  const ids = new Set((categories ?? []).map((category) => category.id))
  const groups = [
    [
      { field: 'reportType', value: 'lost', label: REPORT_TYPE_LABELS.lost },
      { field: 'reportType', value: 'found', label: REPORT_TYPE_LABELS.found },
    ],
    ['dog', 'cat'].filter((id) => ids.has(id)).map((id) => ({ field: 'species', value: id, label: speciesLabel(id) })),
  ].filter((group) => group.length > 0)

  return (
    <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0" role="group" aria-label={t('explore.quickFilters')}>
      {groups.map((group, index) => (
        <ul key={index} className="flex shrink-0 gap-2">
          {group.map((item) => {
            const pressed = filters[item.field] === item.value
            return (
              <li key={item.value}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onChange(item.field, pressed ? '' : item.value)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-pill px-4 text-sm font-semibold whitespace-nowrap ring-1 transition-colors pointer-coarse:h-11',
                    pressed ? 'bg-brand-hover text-fg-inverted ring-brand-hover' : 'bg-panel text-fg ring-border-strong hover:bg-surface-muted',
                  )}
                >
                  {pressed && <Check size={15} aria-hidden="true" />}
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      ))}
    </div>
  )
}

/**
 * One case on Explore, built for scanning many at once. Photo first (about
 * 60% of the card), Lost or Found in words with an icon, the name, then the
 * plain facts as text: what it is, its colours and size, where and when.
 * Chips only for a true trait (a collar) and for a status other than active.
 * The whole card opens the report through the stretched heading link; the
 * arrow is a hint, not a second link. Explore-only: the shared PetCard on the
 * dashboards is unchanged. Its four parts sit on the list's subgrid tracks.
 */
/**
 * The card's spotlight and tilt (bold visual pass): a warm glow follows the
 * pointer and the card leans a few degrees towards it. Mouse only; nothing
 * moves with reduced motion (the .tilt rule lives under no-preference).
 */
function followPointer(event) {
  if (!motionAllowed()) return
  const card = event.currentTarget
  const box = card.getBoundingClientRect()
  const x = event.clientX - box.left
  const y = event.clientY - box.top
  card.style.setProperty('--mx', `${x}px`)
  card.style.setProperty('--my', `${y}px`)
  card.style.setProperty('--ry', `${((x / box.width) - 0.5) * 6}deg`)
  card.style.setProperty('--rx', `${(0.5 - y / box.height) * 6}deg`)
}

function resetPointer(event) {
  event.currentTarget.style.setProperty('--rx', '0deg')
  event.currentTarget.style.setProperty('--ry', '0deg')
}

const ExploreCard = memo(function ExploreCard({ report, highlighted, onPoint }) {
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const sex = report.sex && report.sex !== 'unknown' ? PET_SEX_LABELS[report.sex] : null
  const kind = [report.breed || speciesLabel(report.species), sex].filter(Boolean).join(' · ')
  const colours = [report.primaryColor, report.secondaryColor].filter(Boolean).map(colourLabel).join(' & ')
  const look = [colours, report.size && PET_SIZE_LABELS[report.size]].filter(Boolean).join(' · ')
  const date = formatCardDate(report.incidentDate)
  const hasTrait = report.hasCollar === 'yes'
  const showStatus = report.status !== REPORT_STATUSES.ACTIVE

  return (
    <article
      onMouseEnter={() => onPoint(report.id)}
      onMouseMove={followPointer}
      onMouseLeave={(event) => {
        onPoint(null)
        resetPointer(event)
      }}
      onFocus={() => onPoint(report.id)}
      onBlur={() => onPoint(null)}
      className={cn(
        'spotlight tilt group relative isolate row-span-4 grid min-w-0 grid-cols-1 grid-rows-subgrid overflow-hidden rounded-card bg-panel shadow-card ring-1 transition duration-200',
        'hover:shadow-raised hover:ring-border-strong motion-safe:hover:-translate-y-1 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand',
        highlighted ? 'shadow-raised ring-2 ring-brand-deep' : 'ring-border',
      )}
    >
      {/* 5:4 at least, and the full height of the row's photo track, so
          every photo in a row is the same size. The photo leads, as on Home:
          the kind of report and the date sit on it. */}
      <div className="relative aspect-5/4 overflow-hidden bg-surface-muted">
        <img
          src={photo?.url ?? photoPlaceholder}
          alt={photo?.url ? photo.alt : t('ui.noPhoto')}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover object-[50%_35%] transition-transform duration-500 motion-safe:group-hover:scale-[1.04]"
        />
        <ReportTypeBadge reportType={report.reportType} className="absolute top-3 left-3 shadow-card" />
        {date && (
          <span className="absolute top-3 right-3 rounded-pill bg-panel/90 px-2.5 py-0.5 text-sm font-semibold text-fg shadow-card">{date}</span>
        )}
      </div>

      <header className="px-4 pt-3.5">
        <h3 className="text-card-title font-bold tracking-tight text-fg">
          {/* Stretched link: the whole card opens the report; only the name is announced. */}
          <Link to={`/pet/${report.id}`} className="inline-block min-h-6 after:absolute after:inset-0 after:z-10 focus-visible:outline-none">
            {name}
          </Link>
        </h3>
        <p className="truncate text-sm text-fg-muted">{kind}</p>
      </header>

      <div className="flex flex-col gap-1 px-4 pt-2 text-sm text-fg">
        {look && <p className="truncate">{look}</p>}
        {report.location.city && (
          <p className="flex min-w-0 items-center gap-1.5 font-semibold text-brand-deep">
            <MapPin size={14} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{report.location.city}</span>
          </p>
        )}
      </div>

      <footer className="flex items-end justify-between gap-2 px-4 pt-3 pb-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {showStatus && <StatusBadge status={report.status} variant="pill" />}
          {hasTrait && (
            <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-lost">{t('explore.collar')}</span>
          )}
        </div>
        <ArrowRight
          size={18}
          aria-hidden="true"
          className="shrink-0 text-fg-muted transition-transform group-hover:text-brand-hover motion-safe:group-hover:translate-x-0.5"
        />
      </footer>
    </article>
  )
})

/** The chosen pin on the Map view: a compact preview over the map's foot. */
function MapPreview({ report, onClose }) {
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })

  return (
    <div className="absolute inset-x-3 bottom-[5.5rem] z-[500] sm:right-auto sm:bottom-14 sm:w-96">
      <article className="relative flex items-center gap-3 rounded-card bg-panel p-2.5 pr-12 shadow-raised ring-1 ring-border has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand">
        <img
          src={photo?.url ?? photoPlaceholder}
          alt=""
          className="size-16 shrink-0 rounded-control bg-surface-muted object-cover object-[50%_35%]"
        />
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-fg">
            <Link to={`/pet/${report.id}`} className="after:absolute after:inset-0 after:rounded-card">
              {name}
            </Link>
          </h3>
          <p className="truncate text-sm text-fg-muted">
            {REPORT_TYPE_LABELS[report.reportType]} · {report.location.city}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-1/2 right-2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-fg-muted hover:bg-surface-muted"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </article>
    </div>
  )
}

/**
 * No results. Never "no such pet": only that nothing matches every filter,
 * and why that happens. The ways out are the filters actually set, the
 * loosest first (appearance, then the date, then the place). Below, the
 * newest reports overall, labelled as outside the filters, never as matches.
 */
function NoResults({ filters, hasActiveFilters, onClear, onClearAll, recent }) {
  if (!hasActiveFilters) {
    return (
      <EmptyState
        illustration={emptyReportsImage}
        title={t('explore.none')}
        description={t('explore.noneBody')}
        action={
          <Button as={Link} to="/report/lost" variant="accent">
            {t('nav.reportLost')}
          </Button>
        }
      />
    )
  }

  const ways = [
    (filters.size || filters.color) && { label: t('explore.clearAppearance'), fields: ['size', 'color'] },
    (filters.dateFrom || filters.dateTo) && { label: t('explore.clearDate'), fields: ['dateFrom', 'dateTo'] },
    (filters.areaCode || filters.cityCode || filters.city) && { label: t('explore.clearPlace'), fields: ['areaCode', 'cityCode', 'city'] },
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-xl py-4">
        <h3 className="text-xl font-semibold text-fg">{t('explore.noMatch')}</h3>
        <p className="mt-2 text-fg-muted">{t('explore.noMatchBody')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {ways.map((way) => (
            <Button key={way.label} variant="secondary" onClick={() => onClear(...way.fields)}>
              {way.label}
            </Button>
          ))}
          <Button onClick={onClearAll}>{t('explore.showAll')}</Button>
        </div>
      </div>

      {recent.length > 0 && (
        <section aria-labelledby="explore-recent-outside" className="border-t border-border pt-6">
          <h3 id="explore-recent-outside" className="font-semibold text-fg">
            {t('explore.recentOutside')}
          </h3>
          <p className="mt-1 text-sm text-fg-muted">{t('explore.recentOutsideNote')}</p>
          <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-4">
            {recent.map((report) => (
              <li key={report.id} className="row-span-4 mb-5 grid min-w-0 grid-cols-1 grid-rows-subgrid">
                <ExploreCard report={report} highlighted={false} onPoint={noop} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function noop() {}

/** A 1px transparent image: what the desktop-only artwork shows elsewhere. */
const BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/**
 * The Explore header's artwork: a search field rather than a destination.
 * Widths decide how much of it is drawn, and the animals are only fetched
 * where they are shown (each <picture> falls back to a 1px image):
 *
 *   below 768px   a cropped radar ring, one short observation path, an amber
 *                 and a teal mark; no animals, no extra height
 *   768-1099px    the cat alone, two rings, the Lost mark
 *   1100-1279px   the Aspin and the cat, contour lines, both marks
 *   1280px and up all three, with the rabbit as the small discovery at the
 *                 edge, by its own sighting ring and the Found mark
 *
 * Lost is amber and Found is teal, each with its symbol, as on the map. They
 * are metaphors, not reports: nothing here is data.
 */
/**
 * The pair the header shows: the Aspin behind, the cat in front. Kept as data
 * so a species-specific pair can replace it later without touching the
 * composition (not wired to the filters yet).
 */
const HEADER_PAIR = {
  back: { src: aspinImage, width: 900, height: 831 },
  front: { src: catImage, width: 760, height: 728 },
}

/**
 * The Explore header's artwork, copied from Kyle and Elara's approved mockup
 * (2026-11-16) as one illustration in depth layers, back to front:
 *
 *   1  a pale glow behind the pair, and light search rings: wide arcs over
 *      the animals, centred just below the band
 *   2  a light street-grid fragment in the upper right
 *   3  the Lost (amber, !) and Found (teal, check) marks, each with a dotted
 *      observation curving down through the field
 *   4  the Aspin, highest, behind
 *   5  layered seafoam waves along the foot, with a light highlight line;
 *      the Aspin sinks behind them
 *   6  the cat, lower and in front, looking up towards the Aspin
 *   7  the front wave and leaves at the band's edges
 *
 * Nothing here is data; it is hidden from assistive technology. The animals
 * download only where they are shown: the pair from 1100px, the cat alone
 * from 768px, neither on a phone (a radar fragment and one mark instead).
 */
function SearchConstellation() {
  const { back, front } = HEADER_PAIR

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      {/* Phone: radar fragment, a short dotted observation from a sighting to the Lost mark. */}
      <div className="sm:hidden">
        <span className="absolute -top-24 -right-24 size-56 rounded-full border-[1.5px] border-brand/15" />
        <span className="absolute -top-10 -right-10 size-28 rounded-full border border-brand/15" />
        <svg viewBox="0 0 100 40" fill="none" className="absolute top-9 right-12 w-24">
          <path d="M4 34C30 34 40 12 92 8" className="stroke-brand/40" strokeWidth="1.5" strokeDasharray="2 5" strokeLinecap="round" />
        </svg>
        <span className="absolute top-[3.6rem] right-[8.25rem] size-2 rounded-full bg-brand ring-3 ring-brand/15" />
        <SightingMark kind="lost" className="absolute top-4 right-7 w-5" />
      </div>

      {/* Tablet and up: placed against the page's content width. */}
      <div className="absolute inset-y-0 left-1/2 hidden w-full max-w-[92rem] -translate-x-1/2 sm:block">
        {/* 1 · glow and light search rings. */}
        <span className="absolute top-1/2 left-[72%] hidden size-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-radial from-surface/75 from-10% to-transparent to-70% min-[1100px]:block" />
        <div className="absolute -bottom-[6%] left-[84%] hidden md:block min-[1100px]:left-[73.5%]">
          {['size-[25rem] border-panel/55', 'size-[35rem] border-panel/75', 'size-[47rem] border-panel/45', 'size-[62rem] border-panel/35'].map((ring) => (
            <span key={ring} className={cn('absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border-2', ring)} />
          ))}
        </div>

        {/* 2 · a street-grid fragment, upper right, running off the edge. */}
        <svg viewBox="0 0 400 200" fill="none" className="absolute top-[4%] left-[83%] hidden h-[62%] w-auto min-[1100px]:block">
          <path
            d="M0 40L400 10M20 90L400 60M60 140L400 115M80 0L130 200M190 0L230 200M300 0L330 200M130 92L190 85M230 135L300 128"
            className="stroke-panel/60"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>

        {/* 3 · the observations: Lost curving down towards the search, Found down towards the pair. */}
        <svg viewBox="0 0 140 300" fill="none" preserveAspectRatio="none" className="absolute top-0 left-[48%] hidden h-full w-[14%] min-[1100px]:block">
          <path d="M84 92C74 150 44 220 18 300" className="stroke-accent" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg viewBox="0 0 120 300" fill="none" preserveAspectRatio="none" className="absolute top-0 left-[84%] hidden h-full w-[12%] min-[1100px]:block">
          <path d="M95 156C90 190 62 212 16 226" className="stroke-brand" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <SightingMark
          kind="lost"
          className="absolute top-[12%] right-[3.5rem] w-7 min-[1100px]:top-[9%] min-[1100px]:right-auto min-[1100px]:left-[56.5%] min-[1100px]:w-11 min-[1100px]:-translate-x-1/2"
        />
        <SightingMark kind="found" className="absolute top-[31%] left-[93.5%] hidden w-11 -translate-x-1/2 min-[1100px]:block" />

        {/* 4 · the Aspin: highest and behind. Likely the largest paint on a laptop, so it alone is fetched at high priority. */}
        <picture>
          <source media="(min-width: 68.75rem)" srcSet={back.src} />
          <img
            src={BLANK_GIF}
            alt=""
            width={back.width}
            height={back.height}
            fetchPriority="high"
            className="absolute -bottom-[14%] left-[67%] hidden h-[108%] xl:left-[65.5%] w-auto max-w-none -scale-x-100 select-none min-[1100px]:block"
          />
        </picture>

        {/* 5 · the layered waves along the foot; the Aspin sinks behind them. */}
        <svg viewBox="0 0 900 200" preserveAspectRatio="none" className="absolute right-[min(0px,calc((92rem-100vw)/2))] bottom-0 hidden h-[42%] w-[calc(50%+max(0px,(100vw-92rem)/2))] md:block">
          <path d="M0 200C120 150 300 128 460 132S720 112 900 36V200Z" className="fill-seafoam-strong" />
          <path d="M40 200C200 162 380 150 540 152S780 136 900 96V200Z" className="fill-brand-soft" />
          <path d="M40 200C200 162 380 150 540 152S780 136 900 96" fill="none" className="stroke-panel/80" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>

        {/* 6 · the cat: lower, in front, looking up towards the Aspin. */}
        <picture>
          <source media="(min-width: 48rem)" srcSet={front.src} />
          <img
            src={BLANK_GIF}
            alt=""
            width={front.width}
            height={front.height}
            className="absolute right-6 -bottom-[12%] hidden h-[78%] w-auto max-w-none select-none md:block min-[1100px]:right-auto min-[1100px]:-bottom-[16%] min-[1100px]:left-[51.5%] min-[1100px]:h-[84%] xl:-bottom-[22%] xl:h-[94%]"
          />
        </picture>

        {/* 7 · the front wave, and the page's colour at the foot. */}
        <svg viewBox="0 0 900 60" preserveAspectRatio="none" className="absolute right-[min(0px,calc((92rem-100vw)/2))] bottom-0 hidden h-[12%] w-[calc(54%+max(0px,(100vw-92rem)/2))] md:block">
          <path d="M0 60C180 30 420 18 620 26S820 38 900 30V60Z" className="fill-seafoam-strong" />
          <path d="M0 60C200 46 460 40 900 50V60Z" className="fill-surface" />
        </svg>
      </div>

      {/* In front of the waves: leaves at the band's far edges (the left only where the page margin is wide enough). */}
      <Foliage className="absolute -right-6 -bottom-3 hidden w-44 -scale-x-100 min-[1100px]:block xl:w-60" />
      <Foliage className="absolute -bottom-3 -left-8 hidden w-52 min-[1500px]:block" />
    </div>
  )
}

/** Leaves in the brand's teals, for the band's far edges. Decoration only. */
function Foliage({ className }) {
  const leaf = 'M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z'
  return (
    <svg aria-hidden="true" viewBox="0 0 220 200" className={cn('pointer-events-none', className)}>
      <g className="fill-brand-hover">
        <path d={leaf} transform="translate(20 190) rotate(-70) scale(1.3)" opacity="0.9" />
        <path d={leaf} transform="translate(40 195) rotate(-40) scale(1.5)" opacity="0.85" />
        <path d={leaf} transform="translate(30 198) rotate(-10) scale(1.2)" opacity="0.75" />
      </g>
      <g className="fill-brand">
        <path d={leaf} transform="translate(70 200) rotate(-55) scale(1.1)" opacity="0.7" />
        <path d={leaf} transform="translate(10 160) rotate(-95) scale(0.9)" opacity="0.6" />
      </g>
    </svg>
  )
}

/** A small Lost (amber, !) or Found (teal, check) pin: an observation, not a report. */
function SightingMark({ kind, className }) {
  const lost = kind === 'lost'
  return (
    <svg viewBox="0 0 32 40" className={cn('drop-shadow-sm', className)}>
      <path d="M16 39s14-12.5 14-23A14 14 0 0 0 2 16c0 10.5 14 23 14 23Z" className={lost ? 'fill-accent' : 'fill-brand'} />
      <circle cx="16" cy="16" r="8.5" className="fill-panel" />
      {lost ? (
        <path d="M16 11.5v5M16 20v.01" className="stroke-lost" strokeWidth="2.6" strokeLinecap="round" />
      ) : (
        <path d="m12.2 16.2 2.6 2.6 5-5.2" fill="none" className="stroke-found" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

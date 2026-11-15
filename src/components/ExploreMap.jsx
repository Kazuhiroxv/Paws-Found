import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { ArrowRight, MapPinOff } from 'lucide-react'
import { REPORT_STATUSES, REPORT_TYPES, speciesLabel } from '@/constants'
import { cn } from '@/utils/cn'
import { hasCoordinates } from '@/utils/location'
import { KeepMapSized, WheelZoomWhenChosen } from './ReportMap'
import { FALLBACK_CENTER, FALLBACK_ZOOM, GUEST_MAX_ZOOM, TILE_LAYER } from './mapSetup'
import { t } from '@/i18n'

/**
 * Explore's map (UI-1B, 2026-11-08). Explore-only: the report page keeps
 * ReportMap.
 *
 * What it adds is the link between the map and the cards beside it: the
 * report a card is pointing at (hover or keyboard focus) draws its pin
 * larger with one pulse, and choosing a pin tells the page, which brings
 * that card into view.
 *
 * Privacy is unchanged and is not this component's job to enforce: the API
 * already snaps every public coordinate to a grid (public_coordinate() in
 * api/reports.php, PUBLIC_COORDINATE_GRID 0.004°, roughly 400 m), and a guest
 * still cannot zoom past street level (GUEST_MAX_ZOOM). The pins mark an
 * area, and the legend says so.
 *
 * @param {Object} props
 * @param {Array} props.reports
 * @param {number|null} props.highlightedId  The report a card is pointing at.
 * @param {(id: number) => void} [props.onSelect]  A pin was chosen.
 * @param {boolean} [props.guest]
 * @param {string} [props.height]  Tailwind height classes.
 */
export function ExploreMap({
  reports,
  highlightedId = null,
  onSelect,
  guest = false,
  popups = true,
  height = 'h-96',
  className,
}) {
  // Progressive density (Explore unslop, 2026-11-15): zoomed out, every report
  // is a compact symbol pin; at city level and closer, and only when there are
  // few enough to read, each becomes a small photograph of the pet ringed in
  // its Lost or Found colour. Photos load only once they are shown.
  const [zoom, setZoom] = useState(FALLBACK_ZOOM)
  const maxZoom = guest ? GUEST_MAX_ZOOM : TILE_LAYER.maxZoom

  const { mappable, positions, counts } = useMemo(() => {
    const withCoordinates = reports.filter(hasCoordinates)
    return {
      mappable: withCoordinates,
      positions: withCoordinates.map((report) => [report.location.lat, report.location.lng]),
      counts: {
        lost: withCoordinates.filter((report) => report.reportType === REPORT_TYPES.LOST).length,
        found: withCoordinates.filter((report) => report.reportType === REPORT_TYPES.FOUND).length,
      },
    }
  }, [reports])

  if (mappable.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-environment border border-dashed border-border-strong bg-panel/60 px-6 text-center',
          height,
          className,
        )}
      >
        <MapPinOff size={28} className="text-fg-subtle" aria-hidden="true" />
        <p className="font-semibold text-fg">{t('map.nothing')}</p>
        <p className="max-w-prose text-sm text-fg-muted">{reports.length === 0 ? t('map.noResults') : t('map.noPins')}</p>
      </div>
    )
  }

  return (
    <div className={cn('explore-map relative isolate overflow-hidden rounded-environment ring-1 ring-black/5', height, className)}>
      <MapContainer center={FALLBACK_CENTER} zoom={FALLBACK_ZOOM} maxZoom={maxZoom} scrollWheelZoom={false} className="size-full">
        <TileLayer url={TILE_LAYER.url} attribution={TILE_LAYER.attribution} maxZoom={maxZoom} />
        <KeepMapSized />
        <WheelZoomWhenChosen />
        <FitToReports positions={positions} />
        <ZoomWatcher onZoom={setZoom} />

        {mappable.map((report) => (
          <ReportPin
            key={report.id}
            report={report}
            highlighted={report.id === highlightedId}
            onSelect={onSelect}
            detailed={zoom >= DETAIL_ZOOM && mappable.length <= DETAIL_MAX}
            popup={popups}
          />
        ))}
      </MapContainer>

      {/* What the pins mean, and how many of each are drawn. The words and the
          symbols are the signal; the colours only repeat them. */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex justify-center">
        <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-pill bg-panel/95 px-4 py-2 text-sm text-fg shadow-raised ring-1 ring-black/5 backdrop-blur-sm">
          <span className="flex items-center gap-1.5">
            <LegendPin kind="lost" />
            {t('explore.legendCount', { label: t('labels.reportType.lost'), count: counts.lost })}
          </span>
          <span className="flex items-center gap-1.5">
            <LegendPin kind="found" />
            {t('explore.legendCount', { label: t('labels.reportType.found'), count: counts.found })}
          </span>
          <span className="text-fg-muted">{t('map.approximate')}</span>
        </p>
      </div>
    </div>
  )
}

/** One pin. Larger, with a single pulse, while a card points at it. */
/** From this zoom, with at most this many pins, pins show the pet's photo. */
const DETAIL_ZOOM = 11
const DETAIL_MAX = 40

function ReportPin({ report, highlighted, onSelect, detailed, popup }) {
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const kind = pinKind(report)
  const label = `${t(`labels.reportType.${report.reportType}`)}: ${name}, ${report.location.city}`
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  const photoUrl = detailed ? photo?.url ?? null : null
  const icon = useMemo(() => pinIcon(kind, highlighted, photoUrl), [kind, highlighted, photoUrl])

  return (
    <Marker
      position={[report.location.lat, report.location.lng]}
      icon={icon}
      title={label}
      zIndexOffset={highlighted ? 1000 : 0}
      eventHandlers={{
        click: () => onSelect?.(report.id),
        // The pin is a keyboard stop (Leaflet makes it a button); give it a name.
        add: (event) => event.target.getElement()?.setAttribute('aria-label', label),
      }}
    >
      {popup && (
      <Popup>
        <div className="flex w-48 flex-col gap-1">
          <p className="font-semibold text-fg">{name}</p>
          <p className="text-sm text-fg-muted">{report.location.city}</p>
          <Link to={`/pet/${report.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-hover hover:underline">
            {t('map.viewReport')}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </Popup>
      )}
    </Marker>
  )
}

function pinKind(report) {
  if (report.status === REPORT_STATUSES.RETURNED) return 'returned'
  return report.reportType === REPORT_TYPES.LOST ? 'lost' : 'found'
}

const PIN = {
  lost: { colour: 'var(--color-accent)', symbol: '!' },
  found: { colour: 'var(--color-brand)', symbol: '&check;' },
  returned: { colour: 'var(--color-status-returned)', symbol: '&hearts;' },
}

const iconCache = new Map()

/**
 * A teardrop pin with its symbol, or (zoomed in) a round photograph with the
 * symbol as a badge; the highlighted one is larger and rings once.
 */
function pinIcon(kind, highlighted, photoUrl = null) {
  const key = `${kind}-${highlighted}-${photoUrl ?? ''}`
  if (iconCache.has(key)) return iconCache.get(key)

  if (photoUrl) {
    const size = highlighted ? 56 : 44
    const { colour, symbol } = PIN[kind]
    const safeUrl = String(photoUrl).replace(/["'<>]/g, '')
    const photoIcon = L.divIcon({
      className: '',
      iconSize: [size, size + 8],
      iconAnchor: [size / 2, size + 8],
      popupAnchor: [0, -size - 4],
      html: `<span class="explore-pin-photo${highlighted ? ' is-highlighted' : ''}" style="--pin:${colour};width:${size}px;height:${size}px">
        <img src="${safeUrl}" alt="" loading="lazy" decoding="async" />
        <span class="explore-pin-badge">${symbol}</span>
      </span>`,
    })
    iconCache.set(key, photoIcon)
    return photoIcon
  }

  const size = highlighted ? 36 : 26
  const { colour, symbol } = PIN[kind]
  const icon = L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 2],
    html: `<span class="explore-pin${highlighted ? ' is-highlighted' : ''}" style="--pin:${colour};width:${size}px;height:${size}px">
      <span class="explore-pin-body"><span class="explore-pin-symbol">${symbol}</span></span>
    </span>`,
  })
  iconCache.set(key, icon)
  return icon
}

/** The legend's own small pin, drawn the same way. */
function LegendPin({ kind }) {
  const { colour } = PIN[kind]
  return (
    <span
      aria-hidden="true"
      className="flex size-4 items-center justify-center rounded-full text-[0.6rem] leading-none font-bold text-white"
      style={{ background: colour }}
      dangerouslySetInnerHTML={{ __html: PIN[kind].symbol }}
    />
  )
}

/** Reports the map's zoom so pins can switch between compact and photo. */
function ZoomWatcher({ onZoom }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) })
  useEffect(() => {
    onZoom(map.getZoom())
  }, [map, onZoom])
  return null
}

/** Fit every pin in view, no closer than street level. */
function FitToReports({ positions }) {
  const map = useMap()

  useEffect(() => {
    if (positions.length === 0) return
    if (positions.length === 1) {
      map.setView(positions[0], 13)
      return
    }
    map.fitBounds(positions, { padding: [48, 48], maxZoom: 13 })
  }, [map, positions])

  return null
}

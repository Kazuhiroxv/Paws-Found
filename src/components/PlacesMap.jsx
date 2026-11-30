import { useMemo } from 'react'
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import { TILE_LAYER } from './mapSetup'
import { t } from '@/i18n'

/** Text for a tooltip, which Leaflet treats as HTML. */
const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** Darker teal for more reports: five steps, from the brand scale. */
const STEPS = ['#cfeee6', '#93d4c6', '#4fb3a3', '#1f8c84', '#0b4b49']

/**
 * Reports by city on a map (Reporting Center, 1 Dec 2026). Each city's
 * simplified boundary, shaded by how many published reports it had in the
 * range; a tap or hover names it. The table under the map carries the same
 * numbers for anyone who cannot use the map. Load through LazyMaps.
 *
 * @param {Object} props
 * @param {{city: string, area: string, filed: number, returned: number, geometry: object}[]} props.cities
 */
export function PlacesMap({ cities, height = 'h-80 sm:h-96' }) {
  const max = Math.max(1, ...cities.map((city) => city.filed))
  const shade = (filed) => STEPS[Math.min(STEPS.length - 1, Math.floor(((filed - 1) / max) * STEPS.length))]
  const collection = useMemo(() => ({
    type: 'FeatureCollection',
    features: cities.map((city) => ({ type: 'Feature', geometry: city.geometry, properties: city })),
  }), [cities])
  // Frame every drawn city: [south, west], [north, east] from the coordinates.
  const bounds = useMemo(() => {
    const points = []
    const walk = (value) => (typeof value[0] === 'number' ? points.push(value) : value.forEach(walk))
    cities.forEach((city) => walk(city.geometry.coordinates))
    const lats = points.map((p) => p[1])
    const lngs = points.map((p) => p[0])
    return [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]]
  }, [cities])

  // A circle at each city's middle (its bounding box), sized by its count,
  // so a city still shows when the map is zoomed out to the whole country.
  const centres = useMemo(() => cities.map((city) => {
    const points = []
    const walk = (value) => (typeof value[0] === 'number' ? points.push(value) : value.forEach(walk))
    walk(city.geometry.coordinates)
    const lats = points.map((p) => p[1])
    const lngs = points.map((p) => p[0])
    return { ...city, centre: [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lngs) + Math.max(...lngs)) / 2] }
  }), [cities])

  return (
    <div className={`${height} overflow-hidden rounded-card border border-border`}>
      <MapContainer bounds={bounds} boundsOptions={{ padding: [24, 24] }} scrollWheelZoom={false} className="size-full" attributionControl>
        <TileLayer url={TILE_LAYER.url} attribution={TILE_LAYER.attribution} maxZoom={TILE_LAYER.maxZoom} />
        <GeoJSON
          key={cities.map((city) => city.city_code).join()}
          data={collection}
          style={(feature) => ({ color: '#0b4b49', weight: 1.5, fillColor: shade(feature.properties.filed), fillOpacity: 0.75 })}
          onEachFeature={(feature, layer) => {
            const { city, area, filed, returned } = feature.properties
            layer.bindTooltip(`<strong>${escape(city)}</strong>, ${escape(area)}<br>${escape(t('analytics.map.tip', { filed, returned }))}`, { sticky: true })
          }}
        />
        {centres.map((city) => (
          <CircleMarker
            key={city.city_code}
            center={city.centre}
            radius={7 + Math.round((city.filed / max) * 13)}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: shade(city.filed), fillOpacity: 0.95 }}
          >
            <Tooltip direction="top">{`${city.city}, ${city.area}: ${t('analytics.map.tip', { filed: city.filed, returned: city.returned })}`}</Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}

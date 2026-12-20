import 'leaflet/dist/leaflet.css'
import { divIcon, latLngBounds } from 'leaflet'
import { useEffect, useState } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { env } from '@/config/env'

export interface MapPin {
  id: string
  name: string
  latitude: number
  longitude: number
  kind?: 'normal' | 'critical' | 'inactive' | 'centre'
  note?: string
}

/** Shows that two places belong together. It is dashed, because it is not a route. */
export interface MapConnection {
  id: string
  from: [number, number]
  to: [number, number]
  note: string
}

export interface ShelterMapProps {
  label: string
  pins: MapPin[]
  connections?: MapConnection[]
  /** Makes the map a picker: a click or dragging the pin chooses a place. */
  onPick?: (latitude: number, longitude: number) => void
  onSelect?: (id: string) => void
}

const COLOURS = { normal: '#b45309', critical: '#b91c1c', inactive: '#64748b', centre: '#0f766e' }

/** Shapes as well as colours, so that the kinds can be told apart without seeing colour. */
const GLYPHS = {
  normal: '<circle cx="14" cy="13" r="4" fill="#fff"/>',
  inactive: '<circle cx="14" cy="13" r="4" fill="#fff"/>',
  critical: '<path d="M14 7v7M14 18v.5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  centre: '<rect x="9.5" y="8.5" width="9" height="9" fill="#fff"/>',
}

const icon = (kind: keyof typeof COLOURS) =>
  divIcon({
    className: '',
    iconSize: [28, 36],
    iconAnchor: [14, 35],
    tooltipAnchor: [0, -30],
    html: `<svg viewBox="0 0 28 36" width="28" height="36" aria-hidden="true"><path d="M14 35C14 35 26 22 26 13A12 12 0 0 0 2 13C2 22 14 35 14 35Z" fill="${COLOURS[kind]}" stroke="#fff" stroke-width="2"/>${GLYPHS[kind]}</svg>`,
  })
const ICONS = { normal: icon('normal'), critical: icon('critical'), inactive: icon('inactive'), centre: icon('centre') }

/** India, where the PIN codes of the registration form come from. */
const START = { center: [22.5, 80] as [number, number], zoom: 4 }

export default function ShelterMap({ label, pins, connections = [], onPick, onSelect }: ShelterMapProps) {
  const [failed, setFailed] = useState(false)
  return (
    <div role="region" aria-label={label} className="relative isolate h-full">
      <MapContainer {...START} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          url={env.mapTileUrl}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{ tileerror: () => setFailed(true), tileload: () => setFailed(false) }}
        />
        {onPick ? <Picker onPick={onPick} /> : null}
        <View pins={pins} picking={onPick !== undefined} />
        {connections.map(({ id, from, to, note }) => (
          <Polyline key={id} positions={[from, to]} pathOptions={{ color: '#334155', weight: 2, dashArray: '6 6' }}>
            <Tooltip sticky>{note}</Tooltip>
          </Polyline>
        ))}
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            position={[pin.latitude, pin.longitude]}
            icon={ICONS[pin.kind ?? 'normal']}
            title={pin.name}
            draggable={onPick !== undefined}
            eventHandlers={{
              click: () => onSelect?.(pin.id),
              dragend: (event) => {
                const { lat, lng } = event.target.getLatLng()
                onPick?.(lat, lng)
              },
            }}
          >
            {!onPick && (
              <Tooltip direction="top">
                <strong>{pin.name}</strong>
                {pin.note && <br />}
                {pin.note}
              </Tooltip>
            )}
          </Marker>
        ))}
      </MapContainer>
      {failed && (
        <p role="status" className="absolute inset-x-2 top-2 z-[1000] mx-auto w-fit rounded-md border bg-card px-3 py-1.5 text-xs shadow-sm">
          Map images could not be loaded. Locations are still correct.
        </p>
      )}
    </div>
  )
}

function Picker({ onPick }: { onPick: (latitude: number, longitude: number) => void }) {
  useMapEvents({ click: ({ latlng }) => onPick(latlng.wrap().lat, latlng.wrap().lng) })
  return null
}

/** Brings the pins into view when they change, but leaves the map alone while somebody picks a place they can see. */
function View({ pins, picking }: { pins: MapPin[]; picking: boolean }) {
  const map = useMap()
  const places = JSON.stringify(pins.map(({ latitude, longitude }) => [latitude, longitude]))
  useEffect(() => {
    const points = JSON.parse(places) as [number, number][]
    if (points.length === 0) return
    if (points.length > 1) map.fitBounds(latLngBounds(points), { padding: [36, 36], maxZoom: 14 })
    else if (!picking || map.getZoom() < 8 || !map.getBounds().contains(points[0])) map.setView(points[0], 14)
  }, [map, places, picking])
  return null
}

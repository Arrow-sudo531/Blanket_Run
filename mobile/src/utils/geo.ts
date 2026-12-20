export interface Position {
  latitude: number
  longitude: number
}

const rad = (degrees: number) => (degrees * Math.PI) / 180

/** Along the surface of the earth, so it is always shorter than the way by road. */
export function straightLineKm(a: Position, b: Position): number {
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Opens Google Maps, or the browser if it is not installed. */
export const directionsUrl = ({ latitude, longitude }: Position) =>
  `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`

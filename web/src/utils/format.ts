const number = new Intl.NumberFormat()
const signed = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 })
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const formatNumber = (value: number) => number.format(value)
export const formatSigned = (value: number) => signed.format(value)
export const formatPercent = (ratio: number) => percent.format(ratio)
/** The local calendar day of an instant. */
export const formatDay = (iso: string) => date.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** Formats a YYYY-MM-DD calendar date without letting the time zone shift the day. */
export const formatDate = (isoDate: string) => date.format(new Date(`${isoDate}T00:00:00`))

/** Today in the user's own time zone as YYYY-MM-DD. */
export const todayIso = () => localDate(new Date())

const pad = (value: number) => String(value).padStart(2, '0')
const localDate = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`

/** An instant as the value of a datetime-local input, in the user's own time zone. */
export function toLocalInput(instant: string | Date): string {
  const at = new Date(instant)
  return `${localDate(at)}T${pad(at.getHours())}:${pad(at.getMinutes())}`
}

/** The instants at which the user's local calendar day starts and ends. */
export const startOfDay = (isoDate: string) => new Date(`${isoDate}T00:00:00.000`).toISOString()
export const endOfDay = (isoDate: string) => new Date(`${isoDate}T23:59:59.999`).toISOString()

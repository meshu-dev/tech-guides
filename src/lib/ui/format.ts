// Takes YYYY-MM-DD or a full ISO time, and shows the day in UTC
const format = (options: Intl.DateTimeFormatOptions) => (date: string) =>
  new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

/** 15 Dec 2026 */
export const formatDate = format({ day: 'numeric', month: 'short', year: 'numeric' })

/** Dec 2026 */
export const formatMonth = format({ month: 'short', year: 'numeric' })

/** dev -> Dev. Only the first character changes, so Home Lab stays Home Lab. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

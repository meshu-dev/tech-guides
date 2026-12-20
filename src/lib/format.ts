const format = (options: Intl.DateTimeFormatOptions) => (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

/** 15 Dec 2026 */
export const formatDate = format({ day: 'numeric', month: 'short', year: 'numeric' })

/** Dec 2026 */
export const formatMonth = format({ month: 'short', year: 'numeric' })

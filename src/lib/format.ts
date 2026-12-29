export const numberFormatter = new Intl.NumberFormat('zh-CN')

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value))
}

export function formatCompact(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1).replace(/\.0$/, '')} 亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(1).replace(/\.0$/, '')} 万`
  return formatNumber(value)
}

export function formatPercent(value: number, digits = 0): string {
  return `${(Math.max(0, Math.min(1, value)) * 100).toFixed(digits)}%`
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatHourRange(hour: number): string {
  return `${pad2(hour)}:00–${pad2((hour + 1) % 24)}:00`
}

export function formatHour(hour: number): string {
  return `${pad2(hour)}:00`
}

export function formatDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return dateKey
  return `${parts[1]} 月 ${parts[2]} 日`
}

export function formatDateKeyWithYear(dateKey: string): string {
  const parts = dateKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return dateKey
  return `${parts[0]} 年 ${parts[1]} 月 ${parts[2]} 日`
}

export function toLocalDateKey(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function compactWhitespace(value: string, maxLength = 80): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

export function average(total: number, divisor: number): number {
  return divisor > 0 ? total / divisor : 0
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

export function weekdayMondayFirst(date: Date): number {
  return (date.getDay() + 6) % 7
}

export function dayNumberFromKey(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) return null
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

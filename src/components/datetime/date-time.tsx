import * as React from 'react'

import { format, formatDistanceToNow } from 'date-fns'
import { formatInTimeZone, toZonedTime } from 'date-fns-tz'
import { enUS } from 'date-fns/locale'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'

const DEFAULT_TIMEZONE = 'America/New_York'
const DEFAULT_FORMAT = 'MMM dd, yyyy HH:mm:ss'

/**
 * Gets the timezone abbreviation (e.g., "PST", "EST")
 */
function getTimezoneAbbreviation(date: Date, timezone: string): string {
  return formatInTimeZone(date, timezone, 'zzz', { locale: enUS })
}

// An ISO date and time ending in a UTC offset: +00:00, +0000 or +00. A time is
// required so the day in a date-only string ("2026-12-26") isn't read as one.
const ISO_WITH_OFFSET = /^(\d{4}-\d{2}-\d{2}[Tt ][\d:.]+)([+-]\d{2}):?(\d{2})?$/

/**
 * Parses a date. Strings without a timezone are read as UTC.
 */
function parseDate(date: string | Date): Date {
  if (typeof date !== 'string') return new Date(date)

  const trimmedDate = date.trim()
  if (/[zZ]$/.test(trimmedDate)) return new Date(trimmedDate)

  const withOffset = ISO_WITH_OFFSET.exec(trimmedDate)
  if (withOffset) {
    const [, dateTime, hours, minutes = '00'] = withOffset
    // ±hh:mm is the only offset format every browser has to parse
    return new Date(`${dateTime}${hours}:${minutes}`)
  }

  return new Date(`${trimmedDate}Z`)
}

/**
 * Get the user's local timezone from the browser
 * @returns The timezone string (e.g., "America/New_York")
 */
function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    // Fallback to UTC if timezone detection fails
    return DEFAULT_TIMEZONE
  }
}

interface DateTimeProps {
  date: string | Date
  formatStr?: string
  timezone?: string
  showTimezone?: boolean
  className?: string
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left'
  tooltipAlign?: 'start' | 'center' | 'end'
}

export function formatDateTime(
  date: string | Date,
  formatStr: string = DEFAULT_FORMAT,
  timezone: string,
  showTimezone: boolean = false
): string {
  let timezoneValue = timezone
  if (!timezone) {
    timezoneValue = getBrowserTimezone()
  }

  const parsedDate = parseDate(date)
  const zonedDate = toZonedTime(parsedDate, timezoneValue)
  const formattedDate = format(zonedDate, formatStr)

  if (showTimezone) {
    return `${formattedDate} (${getTimezoneAbbreviation(parsedDate, timezoneValue)})`
  }

  return formattedDate
}

export function getRelativeTime(date: Date): string {
  const parsedDate = parseDate(date)

  return formatDistanceToNow(parsedDate, { addSuffix: true, locale: enUS })
}

export function DateTime({
  date,
  formatStr = DEFAULT_FORMAT,
  timezone,
  showTimezone = false,
  className,
  tooltipSide = 'bottom',
  tooltipAlign = 'start',
}: DateTimeProps): React.ReactElement {
  let timezoneValue = timezone
  if (!timezone) {
    timezoneValue = getBrowserTimezone()
  }

  const formattedDate = formatDateTime(
    date,
    formatStr,
    timezoneValue ?? DEFAULT_TIMEZONE,
    showTimezone
  )

  const parsedDate = parseDate(date)
  const relativeTime = getRelativeTime(parsedDate)
  const utcFormattedDate = formatInTimeZone(parsedDate, 'UTC', DEFAULT_FORMAT, {
    locale: enUS,
  })
  const timezoneFormattedDate = formatInTimeZone(
    parsedDate,
    timezoneValue ?? DEFAULT_TIMEZONE,
    DEFAULT_FORMAT,
    {
      locale: enUS,
    }
  )
  const timestamp = parsedDate.getTime()

  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger>
          <time className={className}>{formattedDate}</time>
        </TooltipTrigger>
        <TooltipContent className="w-full" side={tooltipSide} align={tooltipAlign}>
          <div className="d-list">
            <div className="d-item justify-between">
              <div className="d-label">UTC</div>
              <div className="d-content">{utcFormattedDate}</div>
            </div>
            <div className="d-item justify-between">
              <div className="d-label">{timezoneValue}</div>
              <div className="d-content">{timezoneFormattedDate}</div>
            </div>
            <div className="d-item justify-between">
              <div className="d-label">Relative</div>
              <div className="d-content">{relativeTime}</div>
            </div>
            <div className="d-item justify-between">
              <div className="d-label">Timestamp</div>
              <div className="d-content">{timestamp}</div>
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

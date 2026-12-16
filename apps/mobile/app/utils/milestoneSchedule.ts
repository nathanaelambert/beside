import type { CreateScheduleInput } from "@beside/api-client"

import { currentLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import { unitLabel } from "@/i18n/units"

export type RepeatOption = "none" | "daily" | "weekly" | "monthly" | "monthly-weekday"
export type ScheduleForm = {
  name: string
  quantity: string
  startDate: string
  startTime: string
  endTime: string
  timeZone: string
  repeat: RepeatOption
  end: "never" | "date" | "count"
  until: string
  count: string
}

export function weekdayLabel(index: number, width: "long" | "narrow" = "long") {
  // The first day of the Unix epoch was Thursday. Anchor on its first Sunday.
  return new Intl.DateTimeFormat(currentLanguage(), { weekday: width, timeZone: "UTC" }).format(
    new Date(Date.UTC(1970, 0, 4 + index)),
  )
}
const ordinals = [
  "schedule:first",
  "schedule:second",
  "schedule:third",
  "schedule:fourth",
  "schedule:fifth",
] as const
function ordinalLabel(index: number) {
  return translate(ordinals[index - 1])
}

export function dateInZone(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part("year")}-${part("month")}-${part("day")}`
}

export function initialScheduleForm(now = new Date()): ScheduleForm {
  const timeZone = "America/Toronto"
  const startDate = dateInZone(now, timeZone)
  return {
    name: translate("schedule:attendance"),
    quantity: "1",
    startDate,
    startTime: "17:00",
    endTime: "00:00",
    timeZone,
    repeat: "none",
    end: "never",
    until: `${startDate.slice(0, 4)}-12-31`,
    count: "10",
  }
}

export function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T12:00:00Z`)) &&
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
  )
}

export function repeatOptions(date: string): { value: RepeatOption; label: string }[] {
  const anchor = new Date(`${validDate(date) ? date : "2026-01-01"}T12:00:00Z`)
  const weekday = weekdayLabel(anchor.getUTCDay())
  return [
    { value: "none", label: translate("schedule:once") },
    { value: "daily", label: translate("schedule:daily") },
    { value: "weekly", label: translate("schedule:weekly", { day: weekday }) },
    { value: "monthly", label: translate("schedule:monthly", { day: anchor.getUTCDate() }) },
    {
      value: "monthly-weekday",
      label: translate("schedule:monthlyWeek", {
        position: ordinalLabel(Math.ceil(anchor.getUTCDate() / 7)),
        day: weekday,
      }),
    },
  ]
}

export function scheduleFormToInput(form: ScheduleForm, now = new Date()): CreateScheduleInput {
  if (!form.name.trim() || form.name.trim().length > 200)
    throw new Error(translate("schedule:required"))
  const quantity = Number(form.quantity)
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error(translate("schedule:positive"))
  try {
    new Intl.DateTimeFormat("en", { timeZone: form.timeZone })
  } catch {
    throw new Error(translate("schedule:validZone"))
  }
  if (!validDate(form.startDate)) throw new Error(translate("schedule:validDate"))
  if (form.startDate < dateInZone(now, form.timeZone)) throw new Error(translate("schedule:future"))
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!timePattern.test(form.startTime) || !timePattern.test(form.endTime))
    throw new Error(translate("schedule:validHours"))
  const anchor = new Date(`${form.startDate}T12:00:00Z`)
  const recurrence: CreateScheduleInput["recurrence"] =
    form.repeat === "weekly"
      ? { frequency: "weekly", interval: 1, weekdays: [anchor.getUTCDay()] }
      : form.repeat === "monthly"
        ? { frequency: "monthly", interval: 1, dayOfMonth: anchor.getUTCDate() }
        : form.repeat === "monthly-weekday"
          ? {
              frequency: "monthly-weekday",
              interval: 1,
              weekday: anchor.getUTCDay(),
              ordinal: Math.ceil(anchor.getUTCDate() / 7),
            }
          : { frequency: "daily", interval: 1 }
  const until = form.repeat !== "none" && form.end === "date" ? form.until : null
  const count = form.repeat === "none" ? 1 : form.end === "count" ? Number(form.count) : null
  if (until !== null && (!validDate(until) || until < form.startDate))
    throw new Error(translate("schedule:validEnd"))
  if (count !== null && (!Number.isInteger(count) || count < 1 || count > 10000))
    throw new Error(translate("schedule:validCount"))
  return {
    name: form.name.trim(),
    quantity,
    itemId: null,
    timeZone: form.timeZone,
    startDate: form.startDate,
    startTime: form.startTime,
    endTime: form.endTime,
    endDayOffset: form.endTime <= form.startTime ? 1 : 0,
    recurrence,
    until,
    count,
  }
}

export function shortDate(date: string) {
  if (!validDate(date)) return date
  return new Intl.DateTimeFormat(currentLanguage(), {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00Z`))
}

export function timeLabel(time: string) {
  if (currentLanguage() === "es") return time
  const [hour, minute] = time.split(":").map(Number)
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`
}

export function timeOptions(after?: string) {
  const startMinutes = after ? Number(after.slice(0, 2)) * 60 + Number(after.slice(3)) : -30
  const first = after ? Math.floor(startMinutes / 30) * 30 + 30 : 0
  const length = after ? (1440 - first) / 30 + 1 : 48
  return Array.from({ length }, (_, index) => {
    const minutes = (first + index * 30) % 1440
    const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
    return {
      value,
      label: after && value === "00:00" ? translate("schedule:midnight") : timeLabel(value),
    }
  })
}

export function milestoneHelp(form: Pick<ScheduleForm, "repeat" | "startDate">) {
  const subject =
    form.repeat === "weekly" && validDate(form.startDate)
      ? translate("schedule:eachDay", {
          day: weekdayLabel(new Date(`${form.startDate}T12:00:00Z`).getUTCDay()),
        })
      : translate("schedule:eachDate")
  const monthly = form.repeat === "monthly" || form.repeat === "monthly-weekday"
  return translate("schedule:help", { subject, hint: monthly ? translate("schedule:skip") : "" })
}

/** One line saying when people can check in, e.g. "Check in between 5:00 PM and midnight." */
export function windowHint(form: Pick<ScheduleForm, "startTime" | "endTime">) {
  const end =
    form.endTime === "00:00"
      ? translate("schedule:midnightLower")
      : `${timeLabel(form.endTime)}${form.endTime <= form.startTime ? translate("schedule:tomorrow") : ""}`
  return translate("schedule:window", { start: timeLabel(form.startTime), end })
}

export function overnightHint(form: ScheduleForm) {
  if (form.endTime > form.startTime || !validDate(form.startDate)) return ""
  const day = new Intl.DateTimeFormat(currentLanguage(), {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(`${form.startDate}T12:00:00Z`))
  return form.endTime === "00:00"
    ? translate("schedule:atMidnight", { day })
    : translate("schedule:nextDay")
}

export function quantityLabel(quantity: number, unit: string) {
  return `${quantity} ${unitLabel(unit, quantity)}`
}

export function isWindowOpen(start: string | null, end: string | null, now = Date.now()) {
  return (!start || Date.parse(start) <= now) && (!end || now <= Date.parse(end))
}

export function occurrenceLabels(start: string | null, end: string | null, timeZone: string) {
  if (!start) return { date: translate("actions:anytime"), time: "" }
  const date = new Intl.DateTimeFormat(currentLanguage(), {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(start))
  const time = (value: string) =>
    new Intl.DateTimeFormat(currentLanguage(), {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value))
  const midnight =
    end &&
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(end)) === "00:00"
  return {
    date,
    time: `${time(start)}${end ? ` – ${midnight ? translate("schedule:midnightLower") : time(end)}` : ""}`,
  }
}

export function scheduleSummary(s: CreateScheduleInput) {
  const r = s.recurrence
  const interval = r.interval ?? 1
  let rule: string
  if (r.frequency === "daily")
    rule = interval === 1 ? translate("schedule:daily") : translate("schedule:days", { interval })
  else if (r.frequency === "weekly")
    rule = `${interval === 1 ? translate("schedule:every") : translate("schedule:weeks", { interval })} ${r.weekdays.map((d) => weekdayLabel(d)).join(", ")}`
  else if (r.frequency === "monthly")
    rule = translate("schedule:monthDay", {
      interval:
        interval === 1 ? translate("schedule:month") : translate("schedule:months", { interval }),
      day: r.dayOfMonth,
    })
  else
    rule = translate("schedule:monthWeek", {
      interval:
        interval === 1 ? translate("schedule:month") : translate("schedule:months", { interval }),
      position: r.ordinal === -1 ? translate("schedule:last") : ordinalLabel(r.ordinal),
      day: weekdayLabel(r.weekday),
    })
  const single = r.frequency === "daily" && s.count === 1
  if (single) rule = translate("schedule:single", { date: shortDate(s.startDate) })
  const start = timeLabel(s.startTime)
  const end = timeLabel(s.endTime)
  const window =
    s.endTime === "00:00" && s.endDayOffset === 1
      ? translate("schedule:toMidnight", { time: start })
      : `${currentLanguage() === "en" && start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start}–${end}${s.endDayOffset ? translate("schedule:nextDaySuffix") : ""}`
  const ending = s.until
    ? translate("schedule:until", { date: shortDate(s.until) })
    : !single && s.count
      ? translate(s.count === 1 ? "schedule:oneOccurrence" : "schedule:manyOccurrences", {
          amount: s.count,
        })
      : ""
  return `${rule} · ${window}${ending}`
}

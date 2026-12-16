import type { TxKeyPath } from "@/i18n"
import { translate } from "@/i18n/translate"
/**
 * Words for finishing a milestone. "I was there" only fits a meetup; reading a chapter or
 * logging a run needs its own verb. Scheduled windows are meetups, so they check in.
 */
export type CompletionCopy = {
  /** The button: "Mark as read". */
  action: string
  /** While saving: "Saving…". */
  busy: string
  /** After: "You've read it". */
  done: string
  /** The API stores this canonical title, not the translated button label. */
  logTitle: string
  /** Placeholder for a new milestone's name. */
  placeholder: string
}

type CopyKeys = Record<Exclude<keyof CompletionCopy, "busy">, TxKeyPath>
const byUnit: Partial<Record<string, CopyKeys>> = {
  chapters: {
    action: "complete:markRead",
    done: "complete:readDone",
    logTitle: "complete:read",
    placeholder: "complete:chapters",
  },
  pages: {
    action: "complete:markRead",
    done: "complete:readDone",
    logTitle: "complete:read",
    placeholder: "complete:essay",
  },
  episodes: {
    action: "complete:markWatched",
    done: "complete:watchedDone",
    logTitle: "complete:watched",
    placeholder: "complete:episodes",
  },
  km: {
    action: "complete:didIt",
    done: "complete:didDone",
    logTitle: "complete:did",
    placeholder: "complete:km",
  },
  lessons: {
    action: "complete:markLesson",
    done: "complete:lesson",
    logTitle: "complete:lesson",
    placeholder: "complete:lessonHint",
  },
  minutes: {
    action: "complete:logPractice",
    done: "complete:practiceDone",
    logTitle: "complete:practice",
    placeholder: "complete:week",
  },
}

const generic: CopyKeys = {
  action: "complete:markDone",
  done: "complete:doneDone",
  logTitle: "complete:done",
  placeholder: "complete:step",
}

const checkIn: CopyKeys = {
  action: "complete:checkIn",
  done: "complete:checkDone",
  logTitle: "complete:checkedIn",
  placeholder: "complete:game",
}

export function completionCopy(unit: string | undefined, scheduled: boolean): CompletionCopy {
  const copy = scheduled ? checkIn : ((unit ? byUnit[unit] : undefined) ?? generic)
  return {
    action: translate(copy.action),
    done: translate(copy.done),
    placeholder: translate(copy.placeholder),
    logTitle: translate(copy.logTitle, { lng: "en" }),
    busy: translate("actions:saving"),
  }
}

/** Units worth asking "how much?" for. Sessions and steps are always one at a time. */
export function isCountedUnit(unit: string | undefined) {
  return !!unit && unit !== "sessions" && unit !== "steps"
}

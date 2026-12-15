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
  /** Stored as the log's title. */
  logTitle: string
  /** Placeholder for a new milestone's name. */
  placeholder: string
}

const byUnit: Partial<Record<string, Omit<CompletionCopy, "busy">>> = {
  chapters: {
    action: "Mark as read",
    done: "You've read it",
    logTitle: "Read it",
    placeholder: "e.g. Chapters 1–3",
  },
  pages: {
    action: "Mark as read",
    done: "You've read it",
    logTitle: "Read it",
    placeholder: "e.g. First essay",
  },
  episodes: {
    action: "Mark as watched",
    done: "You've watched it",
    logTitle: "Watched it",
    placeholder: "e.g. Episodes 1–2",
  },
  km: {
    action: "I did it",
    done: "You did it",
    logTitle: "Did it",
    placeholder: "e.g. First 5 km",
  },
  lessons: {
    action: "Mark lesson done",
    done: "Lesson done",
    logTitle: "Lesson done",
    placeholder: "e.g. Lesson 1",
  },
  minutes: {
    action: "Log my practice",
    done: "Practice logged",
    logTitle: "Practised",
    placeholder: "e.g. First week",
  },
}

const generic: Omit<CompletionCopy, "busy"> = {
  action: "Mark as done",
  done: "You're done",
  logTitle: "Done",
  placeholder: "e.g. First step",
}

const checkIn: Omit<CompletionCopy, "busy"> = {
  action: "Check in",
  done: "You're checked in",
  logTitle: "Checked in",
  placeholder: "e.g. Game night",
}

export function completionCopy(unit: string | undefined, scheduled: boolean): CompletionCopy {
  const copy = scheduled ? checkIn : ((unit ? byUnit[unit] : undefined) ?? generic)
  return { ...copy, busy: "Saving…" }
}

/** Units worth asking "how much?" for. Sessions and steps are always one at a time. */
export function isCountedUnit(unit: string | undefined) {
  return !!unit && unit !== "sessions" && unit !== "steps"
}

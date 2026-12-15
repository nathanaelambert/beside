import { english } from "./resources"
import { translate } from "./translate"

import type { TxKeyPath } from "."

// The API currently returns English messages, not stable error codes.
// Match known messages only. Never render arbitrary proxy or exception text.
const messages = new Map<string, TxKeyPath>([
  [english.auth.emailTaken, "auth:emailTaken"],
  [english.auth.alreadySaved, "auth:alreadySaved"],
  [english.auth.incorrect, "auth:incorrect"],
  [english.auth.missingInvite, "auth:missingInvite"],
  [english.auth.unknownCode, "auth:unknownCode"],
  [english.auth.inviteRetry, "auth:inviteRetry"],
  [english.auth.inviteLimit, "auth:inviteLimit"],
  [english.auth.signInLimit, "auth:signInLimit"],
  [english.auth.saveRequired, "auth:saveRequired"],
  [english.island.gardenUnavailable, "island:gardenUnavailable"],
  [english.island.needsArea, "island:needsArea"],
  [english.island.needsTrail, "island:needsTrail"],
  [english.island.needsMilestone, "island:needsMilestone"],
  [english.island.occupied, "island:occupied"],
  [english.island.chooseSpot, "island:chooseSpot"],
  [english.activity.windowClosed, "activity:windowClosed"],
  [english.activity.notStarted, "activity:notStarted"],
])

export function serverMessageKey(error: unknown, fallback: TxKeyPath) {
  const key = error instanceof Error ? messages.get(error.message.trim()) : undefined
  return key ?? fallback
}

export function serverMessage(error: unknown, fallback: TxKeyPath) {
  return translate(serverMessageKey(error, fallback))
}

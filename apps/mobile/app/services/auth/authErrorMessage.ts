import { ApiError } from "@beside/api-client"

import { serverMessage } from "@/i18n/serverMessage"
import { translate } from "@/i18n/translate"

/** Only these locally generated session messages are safe to display as-is. */
export class SessionError extends Error {
  constructor(key: "auth:saveSessionError" | "auth:signInAgain") {
    super(translate(key))
  }
}

export function authErrorMessage(cause: unknown): string {
  if (cause instanceof SessionError) return cause.message
  if (cause instanceof TypeError || (cause instanceof Error && cause.name === "AbortError")) {
    return translate("auth:connectionError")
  }
  if (cause instanceof ApiError) {
    if (cause.status === 408) return translate("auth:connectionError")
    if (cause.status >= 500) return translate("auth:unavailable")
    return serverMessage(cause, "auth:requestError")
  }
  return translate("auth:requestError")
}

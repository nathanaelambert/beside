import { authLimits } from "@beside/api-client"

import { translate } from "@/i18n/translate"

function emailError(email: string): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "" : translate("auth:invalidEmail")
}

export function loginValidation(email: string, password: string): string {
  const invalidEmail = emailError(email)
  if (invalidEmail) return invalidEmail
  if (!password) return translate("auth:missingPassword")
  return ""
}

export function registerValidation(name: string, email: string, password: string): string {
  if (!name.trim()) return translate("auth:missingName")
  const invalidEmail = emailError(email)
  if (invalidEmail) return invalidEmail
  if (password.length < authLimits.passwordMin)
    return translate("auth:shortPassword", { min: authLimits.passwordMin })
  if (password.length > authLimits.passwordMax)
    return translate("auth:longPassword", { max: authLimits.passwordMax })
  return ""
}

export function guestJoinValidation(name: string, inviteCode: string): string {
  if (!name.trim()) return translate("auth:missingDisplayName")
  const length = inviteCode.trim().length
  if (length < authLimits.inviteMin || length > authLimits.inviteMax)
    return translate("auth:invalidInvite")
  return ""
}

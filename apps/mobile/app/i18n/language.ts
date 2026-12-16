import { useEffect, useSyncExternalStore } from "react"
import { getLocales, useLocales } from "expo-localization"
import i18n from "i18next"

import { loadString, saveString } from "@/utils/storage"

export const languageOptions = ["auto", "en", "es"] as const
export type LanguagePreference = (typeof languageOptions)[number]
type Language = Exclude<LanguagePreference, "auto">
const preferenceKey = "beside.language"

let preference: LanguagePreference = "auto"

export function restoreLanguage(): Language {
  const stored = loadString(preferenceKey)
  preference = languageOptions.find((option) => option === stored) ?? "auto"
  return resolveLanguage()
}

export function resolveLanguage(choice: LanguagePreference = preference): Language {
  if (choice !== "auto") return choice
  for (const { languageTag } of getLocales()) {
    const primary = languageTag.split("-")[0].toLowerCase()
    if (primary === "en" || primary === "es") return primary
  }
  return "en"
}

export function currentLanguage(): Language {
  return i18n.language?.split("-")[0] === "es" ? "es" : "en"
}

function setPreference(next: LanguagePreference) {
  preference = next
  saveString(preferenceKey, next)
  void i18n.changeLanguage(resolveLanguage())
}

function subscribe(listener: () => void) {
  if (!i18n.isInitialized) return () => {}
  i18n.on("languageChanged", listener)
  return () => {
    i18n.off("languageChanged", listener)
  }
}

export function useLanguage() {
  const language = useSyncExternalStore(subscribe, currentLanguage)
  const selected = useSyncExternalStore(subscribe, () => preference)
  return { language, preference: selected, setPreference }
}

/** Run once at the navigation root, after i18next has initialized. */
export function useLanguageEnvironment() {
  const locales = useLocales()
  const { language } = useLanguage()

  useEffect(() => {
    if (preference !== "auto") return
    const next = resolveLanguage()
    if (currentLanguage() !== next) void i18n.changeLanguage(next)
  }, [locales])

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = language
  }, [language])
}

import i18n from "i18next"
import type { TOptions } from "i18next"

import { english as fallbackResources } from "./resources"

import type { TxKeyPath } from "."

function fallbackEnglish(key: string, options?: TOptions): string {
  const [ns, rest] = key.includes(":") ? key.split(":", 2) : [undefined, key]
  const resources: Record<string, unknown> = fallbackResources
  let node: unknown = ns ? resources[ns] : resources
  for (const part of (rest ?? "").split(".")) {
    if (!part) continue
    if (node && typeof node === "object" && part in node) {
      node = (node as Record<string, unknown>)[part]
    } else {
      return key
    }
  }
  if (typeof node !== "string") return key
  if (!options) return node
  return node.replace(/\{\{(\w+)\}\}/g, (_, token: string) =>
    token in options ? String((options as Record<string, unknown>)[token]) : `{{${token}}}`,
  )
}

/**
 * Translates text.
 * @param {TxKeyPath} key - The i18n key.
 * @param {TOptions} options - The i18n options.
 * @returns {string} - The translated text.
 */
export function translate(key: TxKeyPath, options?: TOptions): string {
  if (i18n.isInitialized) {
    return i18n.t(key, options)
  }
  return fallbackEnglish(key, options)
}

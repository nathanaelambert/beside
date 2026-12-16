import type { ExpansionZoneId } from "@beside/api-client/garden"
import { guideFor } from "@beside/rewards/guidance"

import { categories, ideas, rewardNames, zones } from "./catalog.es"
import { currentLanguage } from "./language"
import { translate } from "./translate"

// Only translate built-in identifiers, never user-authored names or API payloads.
function spanishEntry<T>(entries: Record<string, T>, id: string) {
  if (currentLanguage() === "es" && Object.prototype.hasOwnProperty.call(entries, id))
    return entries[id]
  return undefined
}

export function rewardName(item: { id?: string; name: string }) {
  return (item.id && spanishEntry(rewardNames, item.id)) || item.name
}

export function categoryLabel(category: string) {
  return spanishEntry(categories, category)?.label ?? category
}

export function categoryHint(category: string) {
  return (
    spanishEntry(categories, category)?.fit ??
    (currentLanguage() === "es" ? translate("reward:defaultHint") : guideFor(category).fit)
  )
}

export function activityIdea(template: { id: string; name: string; description: string }) {
  return spanishEntry(ideas, template.id) ?? template
}

export function zoneCopy(zone: {
  id: ExpansionZoneId
  name: string
  subtitle: string
  flavorText: string
}) {
  return currentLanguage() === "es" ? zones[zone.id] : zone
}

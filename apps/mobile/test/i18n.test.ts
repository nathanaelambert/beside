import { getLocales } from "expo-localization"
import { rewardItems } from "@beside/rewards"
import { categoryGuides } from "@beside/rewards/guidance"
import { act, renderHook } from "@testing-library/react-native"
import i18n from "i18next"

import { initI18n } from "@/i18n"
import { rewardName, activityIdea, categoryLabel, zoneCopy } from "@/i18n/catalog"
import { categories, rewardNames } from "@/i18n/catalog.es"
import { resolveLanguage, useLanguage } from "@/i18n/language"
import { english, spanish } from "@/i18n/resources"
import { serverMessage } from "@/i18n/serverMessage"
import { translate } from "@/i18n/translate"
import { useMessage } from "@/i18n/useMessage"
import { activityScheduleSummary } from "@/services/api/activitySummary"
import { completionCopy } from "@/utils/completionCopy"
import { repeatOptions, quantityLabel, timeLabel } from "@/utils/milestoneSchedule"
import { saveString } from "@/utils/storage"

jest.unmock("i18next")
jest.unmock("@/i18n")
jest.mock("@/utils/storage", () => ({ loadString: () => "es", saveString: jest.fn() }))
jest.mock("expo-localization", () => ({ getLocales: jest.fn() }))

beforeAll(async () => {
  await initI18n()
})

function signature(resource: object, prefix = ""): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  for (const [key, value] of Object.entries(resource)) {
    const name = prefix ? prefix + "." + key : key
    if (typeof value === "string") {
      expect(value.trim()).not.toEqual("")
      result[name] = (value.match(/{{\s*\w+\s*}}/g) ?? []).sort()
    } else Object.assign(result, signature(value, name))
  }
  return result
}

it("provides all English keys and interpolations in Spanish, including every built-in reward", () => {
  expect(signature(spanish)).toEqual(signature(english))
  expect(Object.keys(rewardNames).sort()).toEqual(rewardItems.map((item) => item.id).sort())
  expect(Object.keys(categories).sort()).toEqual(Object.keys(categoryGuides).sort())
})

it("restores the saved preference on startup", () => {
  const { result } = renderHook(() => useLanguage())
  expect(result.current).toMatchObject({ language: "es", preference: "es" })
  expect(translate("auth:visit")).toBe(spanish.auth.visit)
  expect(translate("language:change", { language: "English" })).toBe("Cambiar idioma: English")
})

it("localizes schedules, built-in catalog data and known server errors without rewriting custom content", () => {
  expect(translate("islandLive:joinedIsland", { name: "A & B" })).toContain("A & B")
  expect(translate("activity:idea", { description: "Historia", unit: "páginas" })).toBe(
    "Historia El progreso se mide en páginas.",
  )
  expect(quantityLabel(1, "chapters")).toBe("1 capítulo")
  expect(quantityLabel(2, "chapters")).toBe("2 capítulos")
  expect(timeLabel("17:30")).toBe("17:30")
  expect(repeatOptions("2026-12-15").at(-1)?.label).toBe("Cada mes, el tercer martes")
  expect(completionCopy("chapters", false).action).toBe("Marcar como leído")
  expect(rewardName({ id: "oak-tree", name: "Meadow oak" })).toBe("Roble de pradera")
  expect(categoryLabel("Flowers")).toBe("Flores")
  expect(
    activityIdea({ id: "read-book", name: "Read a book together", description: "" }).name,
  ).toBe("Leer un libro juntos")
  expect(zoneCopy({ id: "gull-point", name: "", subtitle: "", flavorText: "" }).name).toBe(
    "Punta Gaviota",
  )
  expect(rewardName({ id: "custom", name: "My own oak" })).toBe("My own oak")
  expect(serverMessage(new Error(english.auth.incorrect), "auth:requestError")).toBe(
    spanish.auth.incorrect,
  )
  expect(serverMessage(new Error("API request failed"), "auth:requestError")).toBe(
    spanish.auth.requestError,
  )
})

it("updates loaded schedules and notices but keeps log titles unchanged across languages", async () => {
  const { result } = renderHook(() => ({ ...useLanguage(), notice: useMessage() }))
  act(() => result.current.notice[1]("island:unavailable"))
  expect(result.current.notice[0]).toBe(spanish.island.unavailable)
  const read = completionCopy("chapters", false)
  const checkIn = completionCopy("chapters", true)
  const schedules: Parameters<typeof activityScheduleSummary>[0] = []
  expect(activityScheduleSummary(schedules)).toBe(spanish.actions.noSchedule)
  await act(async () => result.current.setPreference("en"))
  expect(activityScheduleSummary(schedules)).toBe(english.actions.noSchedule)
  for (const [localized, canonical] of [
    [read, completionCopy("chapters", false)],
    [checkIn, completionCopy("chapters", true)],
  ]) {
    expect(localized.action).not.toBe(canonical.action)
    expect(localized.logTitle).toBe(canonical.logTitle)
  }
  expect(read.logTitle).toBe("Read it")
  expect(checkIn.logTitle).toBe("Checked in")
  expect(result.current.notice[0]).toBe(english.island.unavailable)
  await act(async () => result.current.setPreference("es"))
})

it("persists changes and notifies subscribers even when the resolved language stays the same", async () => {
  const { result } = renderHook(() => useLanguage())
  await act(async () => result.current.setPreference("en"))
  expect(result.current.language).toBe("en")
  expect(saveString).toHaveBeenCalledWith("beside.language", "en")
  expect(translate("auth:visit")).toBe(english.auth.visit)
  expect(timeLabel("17:30")).toBe("5:30 PM")
  jest
    .mocked(getLocales)
    .mockReturnValue([{ languageTag: "es-CL" }] as ReturnType<typeof getLocales>)
  await act(async () => result.current.setPreference("auto"))
  expect(result.current).toMatchObject({ language: "es", preference: "auto" })
  expect(i18n.language).toBe("es")
  expect(saveString).toHaveBeenLastCalledWith("beside.language", "auto")
  await act(async () => result.current.setPreference("es"))
  expect(result.current.preference).toBe("es")
  expect(resolveLanguage("en")).toBe("en")
  jest
    .mocked(getLocales)
    .mockReturnValue([{ languageTag: "fr-FR" }] as ReturnType<typeof getLocales>)
  expect(resolveLanguage("auto")).toBe("en")
})

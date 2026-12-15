import { currentLanguage } from "./language"

const units = new Map<string, [string, string, string]>([
  ["steps", ["step", "paso", "pasos"]],
  ["pages", ["page", "página", "páginas"]],
  ["chapters", ["chapter", "capítulo", "capítulos"]],
  ["episodes", ["episode", "episodio", "episodios"]],
  ["sessions", ["session", "sesión", "sesiones"]],
  ["lessons", ["lesson", "lección", "lecciones"]],
  ["minutes", ["minute", "minuto", "minutos"]],
])

export function unitLabel(unit: string, quantity?: number) {
  const terms = units.get(unit)
  if (!terms) return unit
  const [singular, one, many] = terms
  return currentLanguage() === "es"
    ? quantity === 1
      ? one
      : many
    : quantity === 1
      ? singular
      : unit
}

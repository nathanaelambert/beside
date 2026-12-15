// The locked zones' veil: a clean palette tone shift, cooler and a little muted. Deterministic,
// so every island palette variant can swap veiled tones exactly like the ground's own colours.

const veiled = new Map<string, string>()
const hex2 = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0")

/**
 * The tone a colour takes under the veil (level 1), and the one step darker tone it takes in a
 * fog bank's cast shadow (level 2).
 */
export function veilTone(color: string, level: 1 | 2 = 1) {
  const key = `${color}${level}`
  let tone = veiled.get(key)
  if (!tone) {
    const r = parseInt(color.slice(1, 3), 16)
    const g = parseInt(color.slice(3, 5), 16)
    const b = parseInt(color.slice(5, 7), 16)
    const k = level === 2 ? 0.84 : 1
    tone = `#${hex2((r * 0.7 + 16) * k)}${hex2((g * 0.76 + 22) * k)}${hex2((b * 0.78 + 42) * k)}`
    veiled.set(key, tone)
  }
  return tone
}

import { portReachesOpenSea } from "./islandLayout"
import { nextSighting, strangerIsland } from "./strangers"

describe("stranger islands", () => {
  it("are grown from the starter island, deterministically", () => {
    const a = strangerIsland(42)
    const b = strangerIsland(42)
    expect([...a.shape.entries()]).toEqual([...b.shape.entries()])
    expect([...a.shape.values()].filter((k) => k === "lighthouse")).toHaveLength(1)
    expect([...a.shape.values()].filter((k) => k === "activity").length).toBeGreaterThanOrEqual(2)
    expect(portReachesOpenSea(a.shape)).toBe(true)
  })

  it("appear every 1 to 15 seconds", () => {
    expect(nextSighting(0)).toBe(1)
    expect(nextSighting(0.999)).toBeLessThan(15)
  })
})

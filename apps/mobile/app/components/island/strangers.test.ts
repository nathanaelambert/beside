import { nextSighting, strangerIsland } from "./strangers"

describe("stranger islands", () => {
  it("are generated deterministically from their seed", () => {
    expect(strangerIsland(42)).toEqual(strangerIsland(42))
    expect(strangerIsland(42).id).toBe("stranger-42")
  })

  it("appear every 1 to 15 seconds", () => {
    expect(nextSighting(0)).toBe(1)
    expect(nextSighting(0.999)).toBeLessThan(15)
  })
})

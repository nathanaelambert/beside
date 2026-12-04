import { islandHelloArt, greetingLift } from "./islandArrivalArt"

it("keeps the greeting balloon rectangular with a single bounded hop", () => {
  expect(new Set(islandHelloArt.pixels.map((row) => row.length))).toEqual(new Set([26]))
  expect([0, 0.5, 1].map((step) => greetingLift(step, 6))).toEqual([0, 6, 0])
})

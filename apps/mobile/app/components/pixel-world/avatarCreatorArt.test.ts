import {
  avatarOptions,
  randomStarterAvatarAppearance,
  type AvatarAppearance,
} from "@beside/api-client"

import { customAvatarFrames } from "./avatarCreatorArt"
import { avatarsForMembers, memberAvatarAppearances } from "./avatars"
import { detailedAvatar } from "./detailedAvatars"

const sample: AvatarAppearance = {
  version: 1,
  skin: "bronze",
  hair: "curly",
  hairColor: "copper",
  glasses: "round",
  outfit: "moss-jacket",
}

it("draws real 48×60 animated portraits with fixed shoes and valid palette keys", () => {
  const { idle, blink, breathe } = customAvatarFrames(sample)
  for (const frame of [idle, blink, breathe]) {
    expect(frame.pixels).toHaveLength(60)
    expect(frame.pixels.every((row) => row.length === 48)).toBe(true)
    expect(frame.pixels.slice(35)).toEqual(idle.pixels.slice(35))
    expect(frame.pixels.at(-1)).toMatch(/o/)
    for (const key of new Set(frame.pixels.join("")))
      if (key !== ".") expect(frame.palette[key]).toMatch(/^#[\da-f]{6}$/i)
  }
  expect(blink.pixels).not.toEqual(idle.pixels)
  expect(breathe.pixels).not.toEqual(idle.pixels)
  expect(customAvatarFrames({ ...sample })).toBe(customAvatarFrames(sample))
})

it("treats hair, glasses, outfit shape and color ramps as independent choices", () => {
  expect(customAvatarFrames({ ...sample, hair: "bald" }).idle.pixels).not.toEqual(
    customAvatarFrames(sample).idle.pixels,
  )
  expect(customAvatarFrames({ ...sample, glasses: "square" }).idle.pixels).not.toEqual(
    customAvatarFrames(sample).idle.pixels,
  )
  const sweater = customAvatarFrames({ ...sample, outfit: "clay-sweater" }).idle
  expect(sweater.pixels.slice(32)).not.toEqual(customAvatarFrames(sample).idle.pixels.slice(32))
})

it("renders every hairstyle and outfit as distinct art with all three poses", () => {
  for (const part of ["hair", "outfit"] as const) {
    const silhouettes = new Set<string>()
    for (const choice of avatarOptions[part]) {
      const { idle, blink, breathe } = customAvatarFrames({ ...sample, [part]: choice })
      // Color variations can share a cut but still produce different outfits.
      silhouettes.add(JSON.stringify(idle))
      for (const frame of [idle, blink, breathe]) {
        expect(frame.pixels).toHaveLength(60)
        expect(frame.pixels.every((row) => row.length === 48)).toBe(true)
        expect(frame.pixels.slice(50)).toEqual(idle.pixels.slice(50))
      }
      expect(blink.pixels).not.toEqual(idle.pixels)
      expect(breathe.pixels).not.toEqual(idle.pixels)
    }
    expect(silhouettes.size).toBe(avatarOptions[part].length)
  }
})

it("raises each custom avatar's own hand and smiles without changing its anchor", () => {
  for (const skin of avatarOptions.skin) {
    for (const hair of avatarOptions.hair) {
      const { idle, wave } = customAvatarFrames({ ...sample, skin, hair })
      expect(wave).toBeDefined()
      expect(wave?.palette).toBe(idle.palette)
      expect(wave?.pixels).toHaveLength(60)
      expect(wave?.pixels.every((row) => row.length === 48)).toBe(true)
      expect(wave?.pixels.slice(50)).toEqual(idle.pixels.slice(50))
      expect(wave?.pixels.slice(18, 24).some((row) => /[sSL]/.test(row.slice(42)))).toBe(true)
      expect(wave?.pixels.slice(23, 29).map((row) => row.slice(20, 30))).not.toEqual(
        idle.pixels.slice(23, 29).map((row) => row.slice(20, 30)),
      )
    }
  }
})

it("limits starter hair and clothing to the neutral subset", () => {
  const random = jest.spyOn(Math, "random")
  try {
    for (const value of [0, 0.25, 0.5, 0.75, 0.9999]) {
      random.mockReturnValue(value)
      const { version, hair, outfit, skin, hairColor, glasses } = randomStarterAvatarAppearance()
      expect(version).toBe(avatarOptions.version)
      expect(["cropped", "swept", "curly", "bob"]).toContain(hair)
      expect(["moss-jacket", "indigo-jacket", "clay-sweater", "ochre-sweater"]).toContain(outfit)
      expect(avatarOptions.skin).toContain(skin)
      expect(avatarOptions.hairColor).toContain(hairColor)
      expect(avatarOptions.glasses).toContain(glasses)
    }
  } finally {
    random.mockRestore()
  }
})

it("applies a custom sprite only to its membership and preserves size, timing and fallback", () => {
  const members = [
    { id: "one", name: "A member" },
    { id: "two", name: "Another member" },
  ]
  const roster = [
    { id: "member-a", connectionId: "a", userId: "one", avatarAppearance: sample },
    { id: "member-b", connectionId: "b", userId: "one" },
    { id: "member-c", connectionId: "a", userId: "two" },
  ]
  const originals = avatarsForMembers(members).map(detailedAvatar)
  const edited = avatarsForMembers(members, memberAvatarAppearances(roster, "a")).map(
    detailedAvatar,
  )
  expect(edited[0]).toEqual({ ...originals[0], frames: customAvatarFrames(sample) })
  expect(edited[1]).toEqual(originals[1])
  expect(
    avatarsForMembers(members, memberAvatarAppearances(roster, "b")).map(detailedAvatar),
  ).toEqual(originals)
})

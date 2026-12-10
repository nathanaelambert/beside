import { itemTraits, rewardItems } from "@beside/rewards"
import { readFileSync } from "fs"
import { join } from "path"

import { islandArt } from "./catalogArt"
import { generatedCatalogArt } from "./catalogArt.generated"
import { treeArtStages } from "./worldDetailArt"

const assets = join(__dirname, "../../../assets/images")

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path: string) {
  const data = readFileSync(path)
  return [data.readUInt32BE(16), data.readUInt32BE(20)]
}

it.each(rewardItems.map((item) => [item.id, item] as const))(
  "gives %s traits and 3× island art at its declared size",
  (id) => {
    const traits = itemTraits[id]!
    expect(traits).toBeDefined()
    const stages = traits.growth ? treeArtStages : (["mature"] as const)
    for (const stage of stages) {
      const art = islandArt(id, { stage })!
      expect(art).toBeDefined()
      expect(art.asset).toBeTruthy()
      expect(art.rows).toHaveLength(art.height)
      if (stage === "mature")
        expect([art.width, art.height]).toEqual([traits.size.width, traits.size.height])
      // Plant and prop frames stand on their third-last row; cottages register on their step.
      if (art.kind !== "cottage") expect(art.rows.findLastIndex(Boolean)).toBe(art.height - 3)
    }
    if (traits.upgrades === "stages")
      expect(islandArt(id, { upgradeCount: 2 })!.asset).not.toBe(islandArt(id)!.asset)
  },
)

it("ships every pipeline PNG at 3× density, for catalog items only", () => {
  const ids = new Set(rewardItems.map((item) => item.id))
  for (const [id, art] of Object.entries(generatedCatalogArt)) {
    expect(ids.has(id)).toBe(true)
    expect(pngSize(join(assets, "catalog", `${id}.png`))).toEqual([art.width * 3, art.height * 3])
    expect(itemTraits[id]!.size).toEqual({ width: art.width, height: art.height })
  }
})

it("has no island art for unknown items, which keep their catalog sprite", () => {
  expect(islandArt("custom-keepsake")).toBeUndefined()
  expect(islandArt("constructor")).toBeUndefined()
})

import { it } from "node:test";
import assert from "node:assert/strict";
import { rewardItems } from "@beside/domain/catalog";
import {
  BesideClient,
  catalogArtHeader,
  hydrateRewardItems,
  placeholderArtifact,
  type ApiState,
} from "./index.ts";

const custom = {
  id: "custom-keepsake",
  name: "Custom keepsake",
  category: "Keepsakes",
  artifact: {
    format: "pixel-art" as const,
    palette: { a: "#123456" },
    pixels: ["a"],
  },
};

it("hydrates omitted built-in artifacts from the bundled catalog by id", () => {
  const slim = rewardItems.map(({ id, name, category }) => ({
    id,
    name,
    category,
  }));
  const hydrated = hydrateRewardItems(slim);
  assert.deepEqual(hydrated, rewardItems);
  // Names and categories still come from the server.
  const renamed = hydrateRewardItems([
    { id: "oak-tree", name: "Big oak", category: "Trees" },
  ]);
  assert.equal(renamed[0]!.name, "Big oak");
  assert.equal(renamed[0]!.artifact, rewardItems[0]!.artifact);
});

it("prefers an inline server artifact over the bundled one", () => {
  const [inlineBuiltIn, inlineCustom] = hydrateRewardItems([
    { ...rewardItems[0]!, artifact: custom.artifact },
    custom,
  ]);
  assert.equal(inlineBuiltIn!.artifact, custom.artifact);
  assert.equal(inlineCustom!.artifact, custom.artifact);
});

it("falls back to a valid 32 × 32 placeholder for unknown ids", () => {
  const [unknown, prototype] = hydrateRewardItems([
    { id: "from-a-newer-server", name: "New", category: "Wilds" },
    { id: "constructor", name: "Odd", category: "Wilds" },
  ]);
  for (const item of [unknown!, prototype!]) {
    assert.equal(item.artifact, placeholderArtifact);
  }
  const { pixels, palette } = placeholderArtifact;
  assert.equal(pixels.length, 32);
  assert.ok(pixels.every((row) => row.length === 32));
  for (const key of new Set(pixels.join("").replaceAll(".", "")))
    assert.match(palette[key]!, /^#[0-9a-f]{6}$/);
  // Like every catalog sprite, it stands on row 29.
  const painted = pixels.flatMap((row, y) => (/[^.]/.test(row) ? [y] : []));
  assert.equal(painted.at(-1), 29);
});

it("asks for the slim state and hydrates it", async () => {
  let headers: Headers | undefined;
  const client = new BesideClient("https://api.example.test", (async (
    _url: string | URL | Request,
    init?: RequestInit,
  ) => {
    headers = new Headers(init?.headers);
    return Response.json({
      rewardItems: [
        { id: "sunflower", name: "Sunflower", category: "Flowers" },
        custom,
      ],
      users: [],
    });
  }) as typeof fetch);
  client.setToken("session");
  const state: ApiState = await client.state();
  assert.equal(headers?.get(catalogArtHeader), "omit");
  assert.equal(headers?.get("Authorization"), "Bearer session");
  assert.equal(
    state.rewardItems[0]!.artifact,
    rewardItems.find((item) => item.id === "sunflower")!.artifact,
  );
  assert.deepEqual(state.rewardItems[1]!.artifact, custom.artifact);
});

import type { ApiHomebase, ApiState, HomebaseGarden, HomebaseLive } from "@beside/api-client"
import { initialMeadowItems } from "@beside/api-client/garden"
import { traitsOf } from "@beside/rewards/traits"

import { attendanceMilestones } from "@/services/api/attendance"
import { rewardsToPlace } from "@/utils/rewardChoice"

import type { IslandLayer } from "./archipelago"
import { islandVariantSeed } from "./archipelagoProps"
import { rewardKey } from "./homeWorld"
import { recolorTerrain } from "./islandPalettes"
import { plantGrowthMidpoint } from "./plantGrowth"
import { buildHomeScene, sortDrawables, type HomeSceneInput } from "./scene"
import { avatarsForMembers, memberAvatarAppearances } from "../pixel-world/avatars"
import { detailedAvatar } from "../pixel-world/detailedAvatars"
import { oakAt } from "../pixel-world/starterOak"

export type GardenSnapshot = { garden: HomebaseGarden; receivedAt: number }
export type IslandSceneInput = {
  base: ApiHomebase
  state: ApiState
  roster?: HomebaseLive["members"]
  snapshot?: GardenSnapshot
  multiple: boolean
  palette: number
}

// The original scenery contributes its trees; its keepsakes are not on the island.
const nativeTrees = initialMeadowItems.filter((item) => traitsOf(item.itemId).sway === "tree")

export function renderIslandScene(
  { base, state, roster, snapshot, multiple, palette }: IslandSceneInput,
  growthMidpoints: Map<string, number>,
) {
  const id = base.id
  const homebase = roster ? { ...base, memberIds: roster.map((member) => member.id) } : base
  const appearances = roster
    ? new Map(
        roster.flatMap(({ id, avatarAppearance }) =>
          avatarAppearance ? [[id, avatarAppearance] as const] : [],
        ),
      )
    : memberAvatarAppearances(state.memberships, id)
  const members =
    roster ??
    state.memberships
      .filter((member) => member.connectionId === id)
      .map(({ userId }) => ({
        id: userId,
        name: state.users.find((user) => user.id === userId)?.name ?? "Member",
        avatarAppearance: appearances.get(userId),
      }))
  const avatars = avatarsForMembers(members, appearances).map(detailedAvatar)
  const garden = snapshot?.garden
  const serverTime = Date.parse(garden?.serverTime ?? "")
  const clientTime = (time: number) => snapshot!.receivedAt + time - serverTime
  const items: HomeSceneInput["items"] = [
    ...nativeTrees,
    ...(garden?.oak ? [oakAt(garden.oak)] : []),
    ...(garden?.rewards ?? []).map((p) => {
      const timed = !!snapshot && Number.isFinite(serverTime)
      const buildDeadline =
        p.buildReadyAt && timed ? clientTime(Date.parse(p.buildReadyAt)) : undefined
      const midpoint = timed ? plantGrowthMidpoint(p, serverTime) : undefined
      let growthYoungAt: number | undefined
      if (midpoint !== undefined) {
        const key = `${p.rewardId}@${p.buildReadyAt}`
        const seen = growthMidpoints.get(key)
        growthYoungAt = Math.min(seen ?? Infinity, clientTime(midpoint))
        growthMidpoints.set(key, growthYoungAt)
      }
      return {
        key: rewardKey(p.rewardId),
        itemId: p.itemId,
        x: p.x,
        y: p.y,
        upgradeCount: p.upgradeCount,
        buildDeadline,
        growthYoungAt,
      }
    }),
  ]
  const baseActivities = state.activities.filter((activity) => activity.connectionId === id)
  const stateNow = Date.parse(state.serverTime ?? "")
  const now = Number.isFinite(stateNow) ? stateNow : Date.now()
  const hasOpenActivity = baseActivities.some(
    (activity) => attendanceMilestones(state.milestones, activity.id, now).open.length > 0,
  )
  const placedIds = new Set((garden?.rewards ?? []).map((p) => p.rewardId))
  const waitingRewards = garden?.unplacedRewards ?? rewardsToPlace(state, id, placedIds)
  const canPlantOak = !!garden && !garden.oak
  const crate = waitingRewards.length
    ? { kind: "reward" as const, count: waitingRewards.length + (canPlantOak ? 1 : 0) }
    : canPlantOak
      ? { kind: "oak" as const, count: 1 }
      : undefined
  const scene = buildHomeScene({
    avatars,
    items,
    variantSeed: multiple ? islandVariantSeed(id) : 0,
    fixtures: {
      hasActivities: baseActivities.length > 0,
      hasOpenActivity,
      crate,
    },
    expansions: garden?.expansions?.map(({ zoneId, status }) => ({ zoneId, status })),
  })
  // One focused island per canvas: every island sits at the origin of its own sea.
  const layer: IslandLayer = {
    key: id,
    map: scene.map,
    frame: scene.frame,
    offset: { x: 0, y: 0 },
    palette,
    zones: scene.zones,
    drawables: multiple ? sortDrawables(recolorTerrain(scene.drawables, palette)) : scene.drawables,
  }
  return { homebase, members, avatars, garden, items, scene, layer, waitingRewards }
}

export type CachedIslandScene = {
  input: IslandSceneInput
  view: ReturnType<typeof renderIslandScene>
}

export function sameIslandInputs(previous: IslandSceneInput, next: IslandSceneInput) {
  return (
    previous.base === next.base &&
    previous.state === next.state &&
    previous.roster === next.roster &&
    previous.snapshot === next.snapshot &&
    previous.multiple === next.multiple &&
    previous.palette === next.palette
  )
}

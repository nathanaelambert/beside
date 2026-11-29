import { AVATAR_WIDTH, memberAvatarStyles, type Avatar } from "./avatars"
import { showcaseAvatarFrames } from "./showcaseAvatarArt"
import { showcaseCompanionFrames } from "./showcaseCompanionArt"

const portraits: Readonly<Partial<Record<string, Avatar["frames"]>>> = {
  ...showcaseAvatarFrames,
  ...showcaseCompanionFrames,
}

// Member mapping preserves each source frame reference even when the key, name,
// position and animation phase are supplied by a real membership.
const illustrations = new Map(
  memberAvatarStyles.map(({ key, frames }) => [frames, portraits[key] ?? frames]),
)

/** Swap the detailed art while preserving the original world rectangle and timing. */
export function detailedAvatar(avatar: Avatar): Avatar {
  const frames = illustrations.get(avatar.frames)
  return frames ? { ...avatar, frames } : avatar
}

/**
 * Thumbnail scale with the footprint of the classic 16 × 20 sprite at `scale`. Portraits
 * draw more texels into it, so each one still lands on whole device pixels.
 */
export function avatarThumbnailScale(avatar: Avatar, scale: number) {
  const width = avatar.frames.idle.pixels[0]?.length || AVATAR_WIDTH
  return (scale * AVATAR_WIDTH) / width
}

import { besideApi } from "@/services/api/beside"
import { loadString, remove, saveString } from "@/utils/storage"

// An invite link opened while signed out is kept until the person has an account, so
// logging in (not only registering) still joins the island and levels up its port.
const PENDING = "island.pendingInvite"

export const savePendingInvite = (code: string) => saveString(PENDING, code)
export const pendingInvite = () => loadString(PENDING) ?? undefined
export const clearPendingInvite = () => remove(PENDING)

/** Join the island behind an invite code. Joining twice is harmless. Returns its id. */
export async function joinIsland(code: string) {
  const result = await besideApi.joinHomebase(code)
  remove(PENDING)
  return result.entityId
}

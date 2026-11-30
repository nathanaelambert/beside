import { ApiError, type BesideClient } from "@beside/api-client"

import { sessionToken } from "./sessionToken"

let storageTail = Promise.resolve()
let retryTail: Promise<void> | undefined

type RevocationApi = Pick<BesideClient, "revokeSession">

/** Serialize credential changes and revocation queue updates across session transitions. */
export function withSessionStorage<T>(action: () => Promise<T>): Promise<T> {
  const result = storageTail.then(action)
  storageTail = result.then(
    () => undefined,
    () => undefined,
  )
  return result
}

export async function queueRevocation(token: string) {
  const pending = await sessionToken.getRevocations()
  if (!pending.includes(token)) await sessionToken.setRevocations([...pending, token])
}

export function retrySessionRevocations(api: RevocationApi, afterRequest = false) {
  // Parallel API responses share a retry. Explicit triggers also pick up tokens queued mid-retry.
  if (afterRequest && retryTail) return retryTail
  const retry = (retryTail ?? Promise.resolve())
    .then(async () => {
      const pending = await withSessionStorage(sessionToken.getRevocations)
      const completed = new Set<string>()
      for (const token of pending) {
        try {
          await api.revokeSession(token)
          completed.add(token)
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) completed.add(token)
        }
      }
      if (completed.size) {
        await withSessionStorage(async () => {
          const current = await sessionToken.getRevocations()
          await sessionToken.setRevocations(current.filter((token) => !completed.has(token)))
        })
      }
    })
    .catch(() => undefined)
  retryTail = retry
  return retry.finally(() => {
    if (retryTail === retry) retryTail = undefined
  })
}

export async function discardSession(api: RevocationApi, token: string) {
  try {
    await withSessionStorage(() => queueRevocation(token))
    void retrySessionRevocations(api)
  } catch {
    await api.revokeSession(token).catch(() => undefined)
  }
}

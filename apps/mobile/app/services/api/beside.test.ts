import { waitFor } from "@testing-library/react-native"

import { retrySessionRevocations } from "@/services/session/sessionRevocations"
import { sessionToken } from "@/services/session/sessionToken"

import { besideApi } from "./beside"

jest.mock("@/services/session/sessionToken", () => {
  let pending = ["old-guest-session"]
  return {
    sessionToken: {
      getRevocations: async () => pending,
      setRevocations: async (tokens: string[]) => {
        pending = tokens
      },
    },
  }
})

it("retries an offline revocation after a subsequent API response using the old bearer", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValueOnce(new Response("[]"))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  besideApi.setToken("new-member-session")

  try {
    await retrySessionRevocations(besideApi)
    await expect(sessionToken.getRevocations()).resolves.toEqual(["old-guest-session"])
    await expect(besideApi.homebases()).resolves.toEqual([])
    await waitFor(async () => expect(await sessionToken.getRevocations()).toEqual([]))

    expect(
      fetch.mock.calls.map(([url, init]) => [new URL(String(url)).pathname, init?.headers]),
    ).toEqual([
      [
        "/api/v1/auth/logout",
        { Accept: "application/json", Authorization: "Bearer old-guest-session" },
      ],
      [
        "/api/v1/homebases",
        { Accept: "application/json", Authorization: "Bearer new-member-session" },
      ],
      [
        "/api/v1/auth/logout",
        { Accept: "application/json", Authorization: "Bearer old-guest-session" },
      ],
    ])
  } finally {
    besideApi.setToken(null)
    fetch.mockRestore()
  }
})

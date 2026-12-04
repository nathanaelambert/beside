import { fetch as streamFetch } from "expo/fetch"
import { BesideClient } from "@beside/api-client"

import { retrySessionRevocations } from "@/services/session/sessionRevocations"

// Public API origin only. AuthProvider restores the token via services/session/sessionToken.
export const besideApi = new BesideClient(
  process.env.EXPO_PUBLIC_BESIDE_API_URL || "http://localhost:3001",
  async (input, init) => {
    // React Native's default fetch can buffer a stream; Expo's streaming fetch
    // uses the browser implementation on web and native readers on iOS/Android.
    const response = String(input).endsWith("/events")
      ? await streamFetch(String(input), {
          headers: init?.headers,
          signal: init?.signal ?? undefined,
        })
      : await fetch(input, init)
    // A response means the API is reachable again. Revocation requests must not retrigger retries.
    if (!String(input).endsWith("/auth/logout")) void retrySessionRevocations(besideApi, true)
    return response
  },
)

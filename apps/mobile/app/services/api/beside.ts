import { BesideClient } from "@beside/api-client"

import { retrySessionRevocations } from "@/services/session/sessionRevocations"

// Public API origin only. AuthProvider restores the token via services/session/sessionToken.
export const besideApi = new BesideClient(
  process.env.EXPO_PUBLIC_BESIDE_API_URL || "http://localhost:3001",
  async (input, init) => {
    const response = await fetch(input, init)
    // A response means the API is reachable again. Revocation requests must not retrigger retries.
    if (!String(input).endsWith("/auth/logout")) void retrySessionRevocations(besideApi, true)
    return response
  },
)

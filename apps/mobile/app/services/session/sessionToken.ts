import * as SecureStore from "expo-secure-store"

const SESSION_KEY = "beside.session-token"
const REVOCATIONS_KEY = "beside.pending-revocations"
const storageOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

/** Native: the session token lives in the device keychain / keystore. */
export const sessionToken = {
  get: () => SecureStore.getItemAsync(SESSION_KEY),
  set: (token: string) => SecureStore.setItemAsync(SESSION_KEY, token, storageOptions),
  clear: () => SecureStore.deleteItemAsync(SESSION_KEY),
  getRevocations: async (): Promise<string[]> =>
    JSON.parse((await SecureStore.getItemAsync(REVOCATIONS_KEY)) ?? "[]"),
  setRevocations: (tokens: string[]) =>
    tokens.length
      ? SecureStore.setItemAsync(REVOCATIONS_KEY, JSON.stringify(tokens), storageOptions)
      : SecureStore.deleteItemAsync(REVOCATIONS_KEY),
}

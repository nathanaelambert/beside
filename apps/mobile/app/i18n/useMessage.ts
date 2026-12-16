import { useState } from "react"

import { translate } from "./translate"

import type { TxKeyPath } from "."

/** Keep the key, so an open notice follows the screen's language. */
export function useMessage() {
  const [key, setKey] = useState<TxKeyPath | "">("")
  return [key ? translate(key) : "", setKey] as const
}

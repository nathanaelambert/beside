import { useEffect, useMemo, useState } from "react"

import { useAuth } from "@/context/AuthContext"
import { loadString, saveString } from "@/utils/storage"

/** Creation and an invitation are two ways to encounter the same concept.
 * Keep the example for this screen, then retire it across the user's islands. */
export function useMilestoneIntro(eligible: boolean) {
  const { user } = useAuth()
  const key = user && !user.isGuest ? "milestone-intro:" + user.id : undefined
  const seen = useMemo(() => !!key && loadString(key) === "seen", [key])
  const [dismissed, setDismissed] = useState<string>()
  const show = eligible && !!key && !seen && dismissed !== key
  useEffect(() => {
    if (show && key) saveString(key, "seen")
  }, [key, show])
  return { show, dismiss: () => setDismissed(key) }
}

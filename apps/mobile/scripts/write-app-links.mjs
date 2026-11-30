import { mkdir, writeFile } from "node:fs/promises"
import { URL } from "node:url"

import app from "../app.json" with { type: "json" }

const appleTeamId = process.env.BESIDE_IOS_TEAM_ID?.trim()
const androidFingerprints = process.env.BESIDE_ANDROID_APP_LINK_FINGERPRINTS?.split(",")
  .map((value) => value.trim())
  .filter(Boolean)
if (appleTeamId && !/^[A-Z0-9]{10}$/.test(appleTeamId)) {
  throw new Error("BESIDE_IOS_TEAM_ID must be a 10-character Apple Developer Team ID.")
}
if (androidFingerprints?.some((value) => !/^(?:[A-F\d]{2}:){31}[A-F\d]{2}$/i.test(value))) {
  throw new Error(
    "BESIDE_ANDROID_APP_LINK_FINGERPRINTS must contain SHA-256 certificate fingerprints.",
  )
}

const output = new URL("../dist/.well-known/", import.meta.url)
if (appleTeamId || androidFingerprints?.length) await mkdir(output, { recursive: true })

if (appleTeamId) {
  const association = {
    applinks: {
      details: [
        {
          appIDs: [`${appleTeamId}.${app.ios.bundleIdentifier}`],
          components: [{ "/": "/join/*" }],
        },
      ],
    },
  }
  await writeFile(new URL("apple-app-site-association", output), JSON.stringify(association))
}

if (androidFingerprints?.length) {
  const association = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: app.android.package,
        sha256_cert_fingerprints: androidFingerprints.map((value) => value.toUpperCase()),
      },
    },
  ]
  await writeFile(new URL("assetlinks.json", output), JSON.stringify(association))
}

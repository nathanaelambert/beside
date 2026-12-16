import { useMemo, useState } from "react"
import { Clipboard, Modal, Platform, StyleSheet, useWindowDimensions, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import type { TxKeyPath } from "@/i18n"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"
import { inviteQrArt, inviteUrl } from "@/utils/inviteQr"

import { activityWorldStyles, WorldButton } from "./ActivityWorld"
import { PixelArtSprite } from "./BesideMark"
import { InviteRosterStatus } from "./iso-world/IslandArrival"
import type { IslandArrival } from "./iso-world/useHomebaseLive"
import type { Avatar } from "./pixel-world/avatars"
import { Screen } from "./Screen"
import { Text } from "./Text"

export function InviteQrSheet({
  homebaseName,
  inviteCode,
  memberCount,
  arrival,
  arrivalAvatar,
  onClose,
}: {
  homebaseName: string
  inviteCode: string
  memberCount?: number
  arrival?: IslandArrival
  arrivalAvatar?: Avatar
  onClose: () => void
}) {
  const url = inviteUrl(inviteCode, Platform.OS === "web" ? window.location.origin : undefined)
  const art = useMemo(() => inviteQrArt(url), [url])
  const { width } = useWindowDimensions()
  const scale = Math.max(1, Math.floor(Math.min(240, width - 72) / art.pixels.length))
  const [copyStatus, setCopyStatus] = useState<TxKeyPath>()

  async function copyLink() {
    try {
      if (Platform.OS === "web") await navigator.clipboard.writeText(url)
      else Clipboard.setString(url)
      setCopyStatus("activity:copied")
    } catch {
      setCopyStatus("activity:selectLink")
    }
  }

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={["top", "bottom"]} style={styles.root}>
        <Screen preset="scroll" backgroundColor={world.paper} contentContainerStyle={styles.page}>
          <View style={styles.card}>
            <Text
              text={homebaseName}
              accessibilityRole="header"
              weight="semiBold"
              style={activityWorldStyles.title}
            />
            <Text text={translate("activity:scan")} style={activityWorldStyles.body} />
            <View
              style={styles.qr}
              accessibilityRole="image"
              accessibilityLabel={translate("activity:inviteQR")}
            >
              <PixelArtSprite art={art} scale={scale} style={styles.qrPaper} />
            </View>
            <Text text={url} selectable style={styles.link} />
            {copyStatus && (
              <Text
                tx={copyStatus}
                accessibilityLiveRegion="polite"
                role="status"
                style={activityWorldStyles.body}
              />
            )}
            <View style={styles.actions}>
              <WorldButton
                text={translate("activity:copyLink")}
                preset="filled"
                style={styles.action}
                onPress={copyLink}
              />
              <WorldButton
                text={translate("actions:close")}
                style={styles.action}
                onPress={onClose}
              />
            </View>
            {memberCount !== undefined && (
              <InviteRosterStatus count={memberCount} arrival={arrival} avatar={arrivalAvatar} />
            )}
          </View>
        </Screen>
      </SafeAreaView>
    </Modal>
  )
}

const qrBackground = "#fff"

const styles = StyleSheet.create({
  action: { flex: 1 },
  actions: { flexDirection: "row", gap: 8 },
  card: {
    alignSelf: "center",
    backgroundColor: world.panel,
    borderColor: world.outline,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    gap: 12,
    maxWidth: 460,
    padding: 16,
    width: "100%",
  },
  link: {
    ...activityWorldStyles.muted,
    backgroundColor: world.paper,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    padding: 10,
  },
  page: { flexGrow: 1, justifyContent: "center", padding: 16 },
  qr: { alignSelf: "center", borderColor: world.outline, borderWidth: worldShape.border },
  qrPaper: { backgroundColor: qrBackground },
  root: { backgroundColor: world.paper, flex: 1 },
})

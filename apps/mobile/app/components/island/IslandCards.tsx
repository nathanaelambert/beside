import { useState } from "react"
import { Pressable, StyleSheet, Switch, View } from "react-native"
import * as Clipboard from "expo-clipboard"

import { RewardSprite } from "@/components/RewardSprite"
import { Text } from "@/components/Text"
import { TextField } from "@/components/TextField"
import { flagLabel, type FlagSignal } from "@/services/island/localIsland"
import { world, worldShape } from "@/theme/world"

import type { Avatar } from "../pixel-world/avatars"

/** A tiny signal flag, so the list reads at a glance. */
export function FlagChip({ flag }: Pick<FlagSignal, "flag">) {
  const [field, mark] =
    flag === "help"
      ? [world.error, world.onForest]
      : flag === "nice-island"
        ? [world.leaf, "#f2c96b"]
        : ["#43659a", world.onForest]
  return (
    <View style={styles.flagPole} accessibilityElementsHidden>
      <View style={[styles.flag, { backgroundColor: field }]}>
        <View style={[styles.flagMark, { backgroundColor: mark }]} />
      </View>
    </View>
  )
}

export function LighthouseCard({
  name,
  light,
  signals,
  onRename,
  onLight,
}: {
  name: string
  light: boolean
  signals: FlagSignal[]
  onRename: (name: string) => Promise<void>
  onLight: (on: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  async function save() {
    const next = draft.trim()
    if (!next || next === name) {
      setEditing(false)
      return
    }
    setSaving(true)
    setError("")
    try {
      await onRename(next)
      setEditing(false)
    } catch {
      setError("We couldn’t rename the island. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <View style={styles.section}>
        <Text text="Island name" style={styles.label} />
        {editing ? (
          <View style={styles.row}>
            <TextField
              testID="lighthouse-name-input"
              containerStyle={styles.grow}
              value={draft}
              onChangeText={setDraft}
              autoFocus
              maxLength={60}
              returnKeyType="done"
              onSubmitEditing={() => void save()}
              style={styles.input}
              accessibilityLabel="Island name"
            />
            <Pressable
              testID="lighthouse-name-save"
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void save()}
              style={styles.primarySmall}
            >
              <Text text={saving ? "Saving…" : "Save"} style={styles.primaryText} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.row}>
            <Text text={name} weight="medium" style={styles.value} numberOfLines={1} />
            <Pressable
              testID="lighthouse-rename"
              accessibilityRole="button"
              onPress={() => {
                setDraft(name)
                setEditing(true)
              }}
              style={styles.secondarySmall}
            >
              <Text text="Rename" style={styles.secondaryText} />
            </Pressable>
          </View>
        )}
        {!!error && <Text text={error} accessibilityRole="alert" style={styles.error} />}
      </View>

      <View style={styles.section}>
        <View style={styles.row}>
          <Text text="Light" weight="medium" style={styles.value} />
          <Switch
            testID="lighthouse-light"
            accessibilityLabel="Light"
            value={light}
            onValueChange={onLight}
            trackColor={{ false: world.line, true: "#e7c35a" }}
            thumbColor={light ? "#fff4cf" : world.panel}
          />
        </View>
        <Text
          text={
            light
              ? "The light is on. Strangers sailing the deep sea won’t come across your island."
              : "The light is off. Strangers sailing the deep sea can come across your island. They won’t see or enter it, but they can sail close, see its shape and send flag signals."
          }
          style={styles.note}
        />
      </View>

      <View style={styles.section}>
        <Text text="Flag signals seen" style={styles.label} />
        {signals.length ? (
          signals
            .slice()
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((signal) => (
              <View key={signal.id} style={styles.signal} testID="lighthouse-signal">
                <FlagChip flag={signal.flag} />
                <View style={styles.grow}>
                  <Text text={flagLabel(signal)} weight="medium" style={styles.value} />
                  <Text
                    text={`${signal.from.name} · ${new Date(signal.at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}`}
                    style={styles.note}
                  />
                </View>
              </View>
            ))
        ) : (
          <Text text="No flags seen around the island yet." style={styles.note} />
        )}
      </View>
    </>
  )
}

export function PortCard({
  level,
  members,
  inviteLink,
  onExplore,
}: {
  level: number
  members: Avatar[]
  inviteLink: string
  /** Take a boat out from the harbour. */
  onExplore: () => void
}) {
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)

  async function invite() {
    setShown(true)
    try {
      await Clipboard.setStringAsync(inviteLink)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <Text
        text={`Port level ${level}. Each person who joins with your invite adds a level, and the harbour grows.`}
        style={styles.note}
      />
      <View style={styles.section}>
        <Text text={`On the island · ${members.length}`} style={styles.label} />
        {members.map((member) => (
          <View key={member.key} style={styles.member}>
            <View style={styles.memberArt}>
              <RewardSprite
                item={{
                  id: member.key,
                  name: member.name,
                  category: "Friends",
                  artifact: member.frames.idle,
                }}
                scale={2}
              />
            </View>
            <Text text={member.name} style={styles.value} numberOfLines={1} />
          </View>
        ))}
        <Pressable
          testID="port-invite"
          accessibilityRole="button"
          onPress={() => void invite()}
          style={styles.primary}
        >
          <Text text="Invite and level up" weight="medium" style={styles.primaryText} />
        </Pressable>
        {shown && (
          <View style={styles.invite} testID="port-invite-link">
            <Text text={inviteLink} selectable style={styles.link} />
            <Text
              text={copied ? "Copied to the clipboard." : "Copy the link above to share it."}
              accessibilityLiveRegion="polite"
              style={styles.note}
            />
          </View>
        )}
      </View>
      <Pressable
        testID="port-explore"
        accessibilityRole="button"
        onPress={onExplore}
        style={styles.secondary}
      >
        <Text text="Explore" weight="medium" style={styles.secondaryText} />
      </Pressable>
    </>
  )
}

export function ActivityCard({ open, onOpen }: { open?: boolean; onOpen: () => void }) {
  return (
    <>
      <Text
        text={
          open
            ? "Lights are on: a session is open now."
            : "An activity cottage. Open it to plan or check in."
        }
        style={styles.note}
      />
      <Pressable
        testID="island-open-activity"
        accessibilityRole="button"
        onPress={onOpen}
        style={styles.primary}
      >
        <Text text="Open activity" weight="medium" style={styles.primaryText} />
      </Pressable>
    </>
  )
}

const styles = StyleSheet.create({
  error: { color: world.error, fontSize: 13, lineHeight: 20 },
  flag: { height: 12, justifyContent: "center", paddingLeft: 4, width: 18 },
  flagMark: { height: 4, width: 8 },
  flagPole: { borderLeftColor: world.ink, borderLeftWidth: 2, height: 22, paddingTop: 1 },
  grow: { flex: 1, gap: 2 },
  input: {
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    color: world.ink,
    flex: 1,
    fontSize: 15,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  invite: {
    backgroundColor: world.meadow,
    borderColor: world.meadowBorder,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    gap: 4,
    padding: 12,
  },
  label: { color: world.muted, fontSize: 12, lineHeight: 18 },
  link: { color: world.ink, fontSize: 13, lineHeight: 20 },
  member: { alignItems: "center", flexDirection: "row", gap: 12 },
  memberArt: {
    alignItems: "center",
    backgroundColor: world.meadow,
    borderRadius: worldShape.smallRadius,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  note: { color: world.muted, fontSize: 12, lineHeight: 18 },
  option: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    flexDirection: "row",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  optionSelected: { backgroundColor: world.meadow, borderColor: world.forest },
  primary: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: worldShape.radius,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  primarySmall: {
    alignItems: "center",
    backgroundColor: world.forest,
    borderRadius: worldShape.smallRadius,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14,
  },
  primaryText: { color: world.onForest, fontSize: 14, lineHeight: 22 },
  row: { alignItems: "center", flexDirection: "row", gap: 12 },
  secondary: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.radius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: worldShape.control,
    paddingHorizontal: 16,
  },
  secondarySmall: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14,
  },
  secondaryText: { color: world.text, fontSize: 14, lineHeight: 22 },
  section: { gap: 10 },
  signal: { alignItems: "center", flexDirection: "row", gap: 12 },
  value: { color: world.ink, flex: 1, fontSize: 15, lineHeight: 22 },
})

const FLAGS = [
  { flag: "help", label: "Help" },
  { flag: "nice-island", label: "Nice island" },
  { flag: "come-to", label: "Come to…" },
] as const

/** Raise a signal flag at an island you're sailing past. */
export function FlagCard({
  stranger,
  invites,
  onSend,
}: {
  /** A stranger's island: you only see its shape, never its name or people. */
  stranger: boolean
  /** Your islands' invite codes, for "come to". */
  invites: { name: string; code: string }[]
  onSend: (flag: FlagSignal["flag"], inviteCode?: string) => void
}) {
  const [flag, setFlag] = useState<FlagSignal["flag"]>("nice-island")
  const [invite, setInvite] = useState(invites[0]?.code)
  const [sent, setSent] = useState(false)
  return (
    <>
      <Text
        text={
          stranger
            ? "Someone lives here. From the water you can only see the island’s shape, but you can still raise a flag."
            : "Raise a flag. The island’s lighthouse keeps a log of signals seen nearby."
        }
        style={styles.note}
      />
      <View style={styles.section}>
        {FLAGS.map((option) => (
          <Pressable
            key={option.flag}
            testID={`flag-${option.flag}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: flag === option.flag }}
            onPress={() => {
              setFlag(option.flag)
              setSent(false)
            }}
            style={[styles.option, flag === option.flag && styles.optionSelected]}
          >
            <FlagChip flag={option.flag} />
            <Text text={option.label} style={styles.value} />
          </Pressable>
        ))}
      </View>
      {flag === "come-to" && (
        <View style={styles.section}>
          <Text text="Invite them to" style={styles.label} />
          {invites.map((option) => (
            <Pressable
              key={option.code}
              accessibilityRole="radio"
              accessibilityState={{ selected: invite === option.code }}
              onPress={() => setInvite(option.code)}
              style={[styles.option, invite === option.code && styles.optionSelected]}
            >
              <Text text={option.name} style={styles.value} numberOfLines={1} />
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        testID="flag-send"
        accessibilityRole="button"
        onPress={() => {
          onSend(flag, flag === "come-to" ? invite : undefined)
          setSent(true)
        }}
        style={styles.primary}
      >
        <Text
          text={sent ? "Raise it again" : "Raise the flag"}
          weight="medium"
          style={styles.primaryText}
        />
      </Pressable>
      {sent && (
        <Text
          text="Flag raised."
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.note}
        />
      )}
    </>
  )
}

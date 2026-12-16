import { forwardRef, ReactNode, Ref, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Image,
  Pressable,
  // eslint-disable-next-line no-restricted-imports
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"

import { BesideMark } from "@/components/BesideMark"
import { Button } from "@/components/Button"
import { LanguageSelector } from "@/components/LanguageSelector"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { TextField, TextFieldProps } from "@/components/TextField"
import Config from "@/config"
import { translate } from "@/i18n/translate"
import { useAppTheme } from "@/theme/context"
import type { ThemedStyle } from "@/theme/types"
import { world, worldEyebrow, worldShape } from "@/theme/world"
import { useWideLayout } from "@/utils/useWideLayout"

import { authHeroSource } from "./authHeroSource"

interface AuthLayoutProps {
  title: string
  description: string
  children: ReactNode
}

/** Windows at least this wide put the form in a side panel next to the island. */
const SPLIT_MIN_WIDTH = 1024

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  const { themed } = useAppTheme()
  const { wide, width } = useWideLayout()
  const content = (
    <>
      <View style={themed($intro)}>
        <View style={themed($brand)} testID="login-brand">
          <BesideMark scale={3} />
          <Text text="beside" weight="bold" style={themed($wordmark)} />
        </View>
        <LanguageSelector />
      </View>
      <View style={$headingBlock}>
        <Text text={title} testID="login-heading" preset="heading" style={$heading} />
        <Text text={description} style={themed($muted)} />
      </View>
      <View style={$form}>{children}</View>
    </>
  )

  if (wide && width >= SPLIT_MIN_WIDTH) {
    // Desktop: the form keeps a phone-width measure in a paper panel; the island fills the rest.
    return (
      <View style={$split} testID="auth-split">
        <View style={$panel}>
          <Screen
            preset="auto"
            safeAreaEdges={["top", "bottom"]}
            contentContainerStyle={$panelPage}
            backgroundColor={world.paper}
          >
            <View style={$measure}>{content}</View>
          </Screen>
        </View>
        <AuthHero caption />
      </View>
    )
  }

  if (wide) {
    // Tablet-sized windows: a centered paper card over the island.
    return (
      <View style={$fill} testID="auth-card">
        <AuthHero />
        <Screen
          preset="auto"
          safeAreaEdges={["top", "bottom"]}
          contentContainerStyle={$cardPage}
          backgroundColor="transparent"
        >
          <View style={$card}>{content}</View>
        </Screen>
      </View>
    )
  }

  return (
    <Screen
      preset="auto"
      safeAreaEdges={["top", "bottom"]}
      contentContainerStyle={themed($page)}
      backgroundColor={world.paper}
    >
      {content}
    </Screen>
  )
}

/** The island beside (or behind) the sign-in form in wide windows. */
function AuthHero({ caption = false }: { caption?: boolean }) {
  return (
    <View style={caption ? $heroPanel : $heroBackdrop} pointerEvents="none">
      {authHeroSource ? (
        <Image
          source={authHeroSource}
          resizeMode="cover"
          style={$heroImage}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {caption ? (
        <View style={$heroCaption}>
          <Text tx="auth:heroTitle" style={worldEyebrow} />
          <Text tx="auth:heroCaption" weight="semiBold" style={$heroCaptionText} />
        </View>
      ) : (
        <View style={$heroScrim} />
      )}
    </View>
  )
}

export const AuthField = forwardRef(function AuthField(props: TextFieldProps, ref: Ref<TextInput>) {
  const { themed } = useAppTheme()
  const [revealed, setRevealed] = useState(false)
  const secret = !!props.secureTextEntry
  return (
    <TextField
      ref={ref}
      autoCorrect={false}
      containerStyle={themed($field)}
      inputWrapperStyle={themed($input)}
      style={$inputText}
      LabelTextProps={{ style: $label }}
      HelperTextProps={{ style: themed($muted) }}
      placeholderTextColor={world.muted}
      {...props}
      secureTextEntry={secret && !revealed}
      RightAccessory={
        secret
          ? () => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate(revealed ? "auth:hidePassword" : "auth:showPassword")}
                testID={props.testID ? `${props.testID}-reveal` : undefined}
                onPress={() => setRevealed(!revealed)}
                style={$reveal}
              >
                <Text tx={revealed ? "auth:hide" : "auth:show"} weight="medium" style={$link} />
              </Pressable>
            )
          : props.RightAccessory
      }
    />
  )
})

/** A quiet "Have an invite code?" link that reveals its field when tapped. */
export function AuthRevealLink({
  testID,
  text,
  onPress,
}: {
  testID: string
  text: string
  onPress: () => void
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={$revealLink}>
      <Text text={text} weight="medium" style={$link} />
    </Pressable>
  )
}

export function AuthError({ message, testID }: { message: string; testID: string }) {
  const { themed } = useAppTheme()
  if (!message) return null
  return (
    <Text
      testID={testID}
      text={message}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={themed($error)}
    />
  )
}

interface AuthSubmitProps {
  testID: string
  text: string
  busyText: string
  busy: boolean
  onPress: () => void
}

export function AuthSubmit({ testID, text, busyText, busy, onPress }: AuthSubmitProps) {
  const { themed } = useAppTheme()
  const [delayed, setDelayed] = useState(false)
  useEffect(() => {
    if (!busy) {
      setDelayed(false)
      return
    }
    const timer = setTimeout(() => setDelayed(true), Config.authFeedbackDelayMs)
    return () => clearTimeout(timer)
  }, [busy])
  const progressText = delayed ? translate("auth:stillWaiting") : busyText
  return (
    <Button
      testID={testID}
      text={busy ? progressText : text}
      accessibilityLiveRegion="polite"
      preset="reversed"
      onPress={onPress}
      disabled={busy}
      style={themed($button)}
      textStyle={$buttonText}
      pressedStyle={$buttonPressed}
      RightAccessory={
        busy
          ? () => (
              <ActivityIndicator
                accessibilityLabel={progressText}
                color={world.onForest}
                style={themed($progress)}
              />
            )
          : undefined
      }
    />
  )
}

interface AuthSwitchLinkProps {
  testID: string
  prompt: string
  action: string
  onPress: () => void
  disabled?: boolean
}

/** "New to Beside? Create an account"-style link between the signed-out screens. */
export function AuthSwitchLink({
  testID,
  prompt,
  action,
  onPress,
  disabled = false,
}: AuthSwitchLinkProps) {
  const { themed } = useAppTheme()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${prompt} ${action}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (!disabled) onPress()
      }}
      style={themed($switch)}
    >
      <Text style={$switchText}>
        <Text text={`${prompt} `} style={themed($muted)} />
        <Text text={action} weight="bold" style={$link} />
      </Text>
    </Pressable>
  )
}

const $page: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  paddingHorizontal: spacing.lg,
  paddingTop: spacing.lg,
  paddingBottom: spacing.xl,
  flexGrow: 1,
})
const $intro: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: spacing.xs,
  marginTop: spacing.md,
  marginBottom: spacing.xxl,
})
const $brand: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: "row",
  flexShrink: 1,
  alignItems: "center",
  gap: spacing.sm,
})
const $wordmark: ThemedStyle<TextStyle> = () => ({
  color: world.forest,
  flexShrink: 1,
  fontSize: 30,
  lineHeight: 36,
  letterSpacing: -1,
})
const $fill: ViewStyle = { flex: 1, backgroundColor: world.sea }
const $split: ViewStyle = { flex: 1, flexDirection: "row", backgroundColor: world.paper }
const $panel: ViewStyle = {
  width: "38%",
  minWidth: 460,
  maxWidth: 600,
  borderRightWidth: 2,
  borderRightColor: world.outline,
  zIndex: 1,
  boxShadow: "6px 0 24px rgba(23, 38, 28, 0.22)",
}
const $panelPage: ViewStyle = {
  flexGrow: 1,
  justifyContent: "center",
  alignItems: "center",
  paddingHorizontal: 40,
  paddingVertical: 48,
}
const $measure: ViewStyle = { width: "100%", maxWidth: 400 }
const $cardPage: ViewStyle = {
  flexGrow: 1,
  justifyContent: "center",
  alignItems: "center",
  padding: 32,
}
const $card: ViewStyle = {
  width: "100%",
  maxWidth: 460,
  backgroundColor: world.paper,
  borderColor: world.outline,
  borderWidth: 2,
  borderRadius: worldShape.sheetRadius,
  paddingHorizontal: 32,
  paddingTop: 16,
  paddingBottom: 28,
  boxShadow: "0 18px 48px rgba(23, 38, 28, 0.38), 0 4px 0 rgba(59, 42, 46, 0.18)",
}
const $heroPanel: ViewStyle = { flex: 1, overflow: "hidden", backgroundColor: world.sea }
const $heroBackdrop: ViewStyle = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  backgroundColor: world.sea,
}
const $heroImage = { width: "100%", height: "100%" } as const
const $heroScrim: ViewStyle = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  backgroundColor: world.pageScrim,
}
const $heroCaption: ViewStyle = {
  position: "absolute",
  left: 32,
  bottom: 32,
  maxWidth: 460,
  gap: 4,
  backgroundColor: world.panel,
  borderColor: world.outline,
  borderWidth: 2,
  borderRadius: worldShape.radius,
  paddingHorizontal: 16,
  paddingVertical: 12,
  boxShadow: "0 4px 0 rgba(59, 42, 46, 0.26)",
}
const $heroCaptionText: TextStyle = { color: world.ink, fontSize: 16, lineHeight: 22 }
const $headingBlock: ViewStyle = { gap: 6, marginBottom: 28 }
const $form: ViewStyle = {}
const $reveal: ViewStyle = { justifyContent: "center", paddingHorizontal: 14, alignSelf: "stretch" }
const $revealLink: ViewStyle = { alignSelf: "flex-start", paddingVertical: 8, marginBottom: 8 }
const $muted: ThemedStyle<TextStyle> = () => ({ color: world.muted })
const $field: ThemedStyle<ViewStyle> = ({ spacing }) => ({ marginBottom: spacing.md })
const $input: ThemedStyle<ViewStyle> = () => ({
  borderRadius: worldShape.radius,
  backgroundColor: world.paper,
  borderColor: world.line,
  minHeight: 52,
  alignItems: "center",
})
const $button: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  marginTop: spacing.xs,
  minHeight: 56,
  borderRadius: worldShape.radius,
  borderWidth: 0,
  backgroundColor: world.forest,
})
const $buttonText: TextStyle = { color: world.onForest }
const $buttonPressed: ViewStyle = { backgroundColor: world.ink }
const $heading: TextStyle = { color: world.ink }
const $label: TextStyle = { color: world.text }
const $inputText: TextStyle = { color: world.ink }
const $error: ThemedStyle<TextStyle> = ({ spacing }) => ({
  color: world.error,
  marginBottom: spacing.sm,
})
const $progress: ThemedStyle<ViewStyle> = ({ spacing }) => ({ marginLeft: spacing.xs })
const $switch: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  marginTop: spacing.md,
  paddingVertical: spacing.xs,
})
const $switchText: TextStyle = { textAlign: "center" }
const $link: TextStyle = { color: world.forest }

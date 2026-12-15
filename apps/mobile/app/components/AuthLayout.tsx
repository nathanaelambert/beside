import { forwardRef, ReactNode, Ref, useState } from "react"
// eslint-disable-next-line no-restricted-imports
import { ActivityIndicator, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"

import { BesideMark } from "@/components/BesideMark"
import { Button } from "@/components/Button"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { TextField, TextFieldProps } from "@/components/TextField"
import { useAppTheme } from "@/theme/context"
import type { ThemedStyle } from "@/theme/types"
import { world, worldShape } from "@/theme/world"

interface AuthLayoutProps {
  title: string
  description: string
  children: ReactNode
}

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  const { themed } = useAppTheme()
  return (
    <Screen
      preset="auto"
      safeAreaEdges={["top", "bottom"]}
      contentContainerStyle={themed($page)}
      backgroundColor={world.paper}
    >
      <View style={themed($intro)} testID="login-brand">
        <BesideMark scale={3} />
        <Text text="beside" weight="bold" style={themed($wordmark)} />
      </View>
      <View style={$headingBlock}>
        <Text text={title} testID="login-heading" preset="heading" style={$heading} />
        <Text text={description} style={themed($muted)} />
      </View>
      <View style={$form}>{children}</View>
    </Screen>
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
                accessibilityLabel={revealed ? "Hide password" : "Show password"}
                testID={props.testID ? `${props.testID}-reveal` : undefined}
                onPress={() => setRevealed(!revealed)}
                style={$reveal}
              >
                <Text text={revealed ? "Hide" : "Show"} weight="medium" style={$link} />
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
  return (
    <Button
      testID={testID}
      text={busy ? busyText : text}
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
                accessibilityLabel={busyText}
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
  gap: spacing.sm,
  marginTop: spacing.md,
  marginBottom: spacing.xxl,
})
const $wordmark: ThemedStyle<TextStyle> = () => ({
  color: world.forest,
  fontSize: 30,
  lineHeight: 36,
  letterSpacing: -1,
})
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

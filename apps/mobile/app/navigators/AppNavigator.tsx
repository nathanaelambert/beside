/**
 * The app navigator (formerly "AppNavigator" and "MainNavigator") is used for the primary
 * navigation flows of your app.
 * Generally speaking, it will contain an auth flow (registration, login, forgot password)
 * and a "main" flow which the user will use once logged in.
 */
import { useEffect } from "react"
import { ActivityIndicator, View, ViewStyle } from "react-native"
import * as SplashScreen from "expo-splash-screen"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"

import { BesideMark } from "@/components/BesideMark"
import { Button } from "@/components/Button"
import { ACTIVITY_PAGE_MAX_WIDTH, AVATAR_EDITOR_MAX_WIDTH, PageFrame } from "@/components/PageFrame"
import { Text } from "@/components/Text"
import Config from "@/config"
import { useAuth } from "@/context/AuthContext"
import { useLanguageEnvironment } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import { ActivitiesScreen } from "@/screens/ActivitiesScreen"
import { ActivityCreateScreen } from "@/screens/ActivityCreateScreen"
import { ActivityDetailScreen } from "@/screens/ActivityDetailScreen"
import { AvatarEditorScreen } from "@/screens/AvatarEditorScreen"
import { ErrorBoundary } from "@/screens/ErrorScreen/ErrorBoundary"
import { GuestJoinScreen } from "@/screens/GuestJoinScreen"
import { HomeBaseScreen } from "@/screens/HomeBaseScreen"
import { LoginScreen } from "@/screens/LoginScreen"
import { PixelWorldScreen } from "@/screens/PixelWorldScreen"
import { RegisterScreen } from "@/screens/RegisterScreen"
import { RewardItemsScreen } from "@/screens/RewardItemsScreen"
import { WelcomeScreen } from "@/screens/WelcomeScreen"
import { useAppTheme } from "@/theme/context"
import { useWideLayout } from "@/utils/useWideLayout"

import { DemoNavigator } from "./DemoNavigator"
import type { AppStackParamList, NavigationProps } from "./navigationTypes"
import { navigationRef, useBackButtonHandler } from "./navigationUtilities"

/**
 * This is a list of all the route names that will exit the app if the back button
 * is pressed while in that screen. Only affects Android.
 */
const exitRoutes = Config.exitRoutes

// Documentation: https://reactnavigation.org/docs/stack-navigator/
const Stack = createNativeStackNavigator<AppStackParamList>()

const AppStack = () => {
  const { isAuthenticated } = useAuth()
  const { wide } = useWideLayout()

  const {
    theme: { colors },
  } = useAppTheme()

  // In a wide browser window, page screens float as framed cards (see PageFrame), so keep the
  // island visible underneath them instead of swapping it out.
  const framedPage = wide
    ? {
        presentation: "transparentModal" as const,
        contentStyle: { backgroundColor: "transparent" },
      }
    : undefined

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        navigationBarColor: colors.background,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
      initialRouteName={isAuthenticated ? "HomeBase" : "Login"}
    >
      {isAuthenticated ? (
        <Stack.Group navigationKey="signed-in">
          <Stack.Screen name="HomeBase" component={HomeBaseScreen} />
          <Stack.Screen
            name="AvatarEditor"
            component={AvatarEditorScreen}
            options={framedPage}
            layout={({ children }) => (
              <PageFrame maxWidth={AVATAR_EDITOR_MAX_WIDTH}>{children}</PageFrame>
            )}
          />
          <Stack.Screen name="Activities" component={ActivitiesScreen} />
          <Stack.Screen
            name="ActivityCreate"
            component={ActivityCreateScreen}
            options={framedPage}
            layout={({ children }) => <PageFrame>{children}</PageFrame>}
          />
          <Stack.Screen
            name="ActivityDetail"
            component={ActivityDetailScreen}
            options={framedPage}
            layout={({ children }) => (
              <PageFrame maxWidth={ACTIVITY_PAGE_MAX_WIDTH}>{children}</PageFrame>
            )}
          />
          <Stack.Screen name="Welcome" component={WelcomeScreen} />

          <Stack.Screen name="Demo" component={DemoNavigator} />
        </Stack.Group>
      ) : (
        <Stack.Group navigationKey="signed-out">
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </Stack.Group>
      )}

      {/* Keep invitation links mounted through sign-in so the invited island can open. */}
      <Stack.Screen name="GuestJoin" component={GuestJoinScreen} />
      {/** 🔥 Your screens go here */}
      <Stack.Screen name="RewardItems" component={RewardItemsScreen} />
      <Stack.Screen name="PixelWorld" component={PixelWorldScreen} />
      {/* IGNITE_GENERATOR_ANCHOR_APP_STACK_SCREENS */}
    </Stack.Navigator>
  )
}

export const AppNavigator = (props: NavigationProps) => {
  useLanguageEnvironment()
  const { isRestoring, restoreError, retryRestore } = useAuth()
  const {
    navigationTheme,
    theme: { colors },
  } = useAppTheme()

  useBackButtonHandler((routeName) => exitRoutes.includes(routeName))

  useEffect(() => {
    if (!isRestoring) SplashScreen.hideAsync().catch(() => undefined)
  }, [isRestoring])

  if (isRestoring || restoreError) {
    return (
      <View style={[$restoring, { backgroundColor: colors.background }]}>
        {isRestoring ? (
          <>
            <BesideMark scale={4} />
            <ActivityIndicator
              accessibilityLabel={translate("actions:restoring")}
              color={colors.tint}
            />
          </>
        ) : (
          <>
            <Text text={restoreError} accessibilityRole="alert" />
            <Button text={translate("actions:retry")} onPress={retryRestore} />
          </>
        )}
      </View>
    )
  }

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme} {...props}>
      <ErrorBoundary catchErrors={Config.catchErrors}>
        <AppStack />
      </ErrorBoundary>
    </NavigationContainer>
  )
}

const $restoring: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  padding: 24,
  gap: 16,
}

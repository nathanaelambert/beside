import { ComponentProps } from "react"
import type { AvatarAppearance } from "@beside/api-client"
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs"
import {
  CompositeScreenProps,
  NavigationContainer,
  NavigatorScreenParams,
} from "@react-navigation/native"
import { NativeStackScreenProps } from "@react-navigation/native-stack"

// Demo Tab Navigator types
export type DemoTabParamList = {
  DemoCommunity: undefined
  DemoShowroom: { queryIndex?: string; itemIndex?: string }
  DemoDebug: undefined
  DemoPodcastList: undefined
}

// App Stack Navigator types
export type AppStackParamList = {
  Welcome: undefined
  Login: { inviteCode?: string } | undefined
  Register: { inviteCode?: string } | undefined
  GuestJoin: { inviteCode?: string } | undefined
  AvatarEditor: { connectionId: string; homebaseName: string; appearance?: AvatarAppearance }
  /** `rewardId` focuses an earned reward; with `place`, starts placing it. */
  HomeBase: { connectionId?: string; rewardId?: string; place?: boolean } | undefined
  Activities: { connectionId: string }
  ActivityCreate: { connectionId: string }
  ActivityDetail: { activityId: string; guideMilestoneId?: string }
  Demo: NavigatorScreenParams<DemoTabParamList>
  RewardItems: undefined
  PixelWorld: undefined
  // 🔥 Your screens go here
  // IGNITE_GENERATOR_ANCHOR_APP_STACK_PARAM_LIST
}

export type AppStackScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>

export type DemoTabScreenProps<T extends keyof DemoTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<DemoTabParamList, T>,
  AppStackScreenProps<keyof AppStackParamList>
>

export interface NavigationProps extends Partial<
  ComponentProps<typeof NavigationContainer<AppStackParamList>>
> {}

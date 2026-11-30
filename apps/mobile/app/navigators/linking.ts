import * as Linking from "expo-linking"
import type { LinkingOptions } from "@react-navigation/native"

import type { AppStackParamList } from "@/navigators/navigationTypes"

import inviteLinks from "../../invite-links.json"

export const linking: LinkingOptions<AppStackParamList> = {
  prefixes: [Linking.createURL("/"), "beside://", `https://${inviteLinks.host}`],
  config: {
    screens: {
      Login: {
        path: "",
      },
      HomeBase: "home",
      GuestJoin: "join/:inviteCode?",
      Welcome: "welcome",
      RewardItems: "rewards",
      PixelWorld: "world",
      Demo: {
        screens: {
          DemoShowroom: {
            path: "showroom/:queryIndex?/:itemIndex?",
          },
          DemoDebug: "debug",
          DemoPodcastList: "podcast",
          DemoCommunity: "community",
        },
      },
    },
  },
}

import { actionsEn, actionsEs } from "./actions"
import { activityEn, activityEs } from "./activity"
import { authEn, authEs } from "./auth"
import { avatarEn, avatarEs } from "./avatar"
import { completeEn, completeEs } from "./complete"
import en from "./en"
import es from "./es"
import { islandEn, islandEs } from "./island"
import { islandLiveEn, islandLiveEs } from "./islandLive"
import { islandTourEn, islandTourEs } from "./islandTour"
import { languageLabelsEn, languageLabelsEs } from "./languageLabels"
import { previewEn, previewEs } from "./preview"
import { rewardEn, rewardEs } from "./reward"
import { scheduleEn, scheduleEs } from "./schedule"

export const english = {
  ...en,
  actions: actionsEn,
  activity: activityEn,
  auth: authEn,
  avatar: avatarEn,
  complete: completeEn,
  island: islandEn,
  islandLive: islandLiveEn,
  islandTour: islandTourEn,
  language: languageLabelsEn,
  preview: previewEn,
  reward: rewardEn,
  schedule: scheduleEn,
}

export const spanish = {
  ...es,
  actions: actionsEs,
  activity: activityEs,
  auth: authEs,
  avatar: avatarEs,
  complete: completeEs,
  island: islandEs,
  islandLive: islandLiveEs,
  islandTour: islandTourEs,
  language: languageLabelsEs,
  preview: previewEs,
  reward: rewardEs,
  schedule: scheduleEs,
}

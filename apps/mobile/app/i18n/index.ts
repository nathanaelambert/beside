import { I18nManager } from "react-native"
import i18n from "i18next"
import { initReactI18next } from "react-i18next"
import "intl-pluralrules"

import { restoreLanguage } from "./language"
import { english, spanish } from "./resources"

const initialLanguage = restoreLanguage()
export const isRTL = i18n.dir(initialLanguage) === "rtl"
I18nManager.allowRTL(isRTL)

export async function initI18n() {
  await i18n.use(initReactI18next).init({
    resources: { en: english, es: spanish },
    lng: initialLanguage,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  })
  return i18n
}

export type TxKeyPath = RecursiveKeyOf<typeof english>

// via: https://stackoverflow.com/a/65333050
type RecursiveKeyOf<TObj extends object> = {
  [TKey in keyof TObj & (string | number)]: RecursiveKeyOfHandleValue<TObj[TKey], `${TKey}`, true>
}[keyof TObj & (string | number)]

type RecursiveKeyOfInner<TObj extends object> = {
  [TKey in keyof TObj & (string | number)]: RecursiveKeyOfHandleValue<TObj[TKey], `${TKey}`, false>
}[keyof TObj & (string | number)]

type RecursiveKeyOfHandleValue<
  TValue,
  Text extends string,
  IsFirstLevel extends boolean,
> = TValue extends any[]
  ? Text
  : TValue extends object
    ? IsFirstLevel extends true
      ? Text | `${Text}:${RecursiveKeyOfInner<TValue>}`
      : Text | `${Text}.${RecursiveKeyOfInner<TValue>}`
    : Text

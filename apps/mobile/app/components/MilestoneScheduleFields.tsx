import { useRef, useState } from "react"
// eslint-disable-next-line no-restricted-imports
import { Pressable, ScrollView, TextInput, TextStyle, View, ViewStyle } from "react-native"

import { currentLanguage } from "@/i18n/language"
import { translate } from "@/i18n/translate"
import { world, worldShape } from "@/theme/world"
import { weekdayLabel } from "@/utils/milestoneSchedule"
import {
  dateInZone,
  milestoneHelp,
  repeatOptions,
  shortDate,
  timeLabel,
  timeOptions,
  validDate,
  windowHint,
  type RepeatOption,
  type ScheduleForm,
} from "@/utils/milestoneSchedule"

import { Icon } from "./Icon"
import { Text } from "./Text"
import { formStyles, OptionList, RowGroup, SelectRow, FieldLabel } from "./WorldForm"

/**
 * A compact select: a settings-style row that opens its options in place.
 * Pass `bare` to render just the row and list, for use inside an existing RowGroup.
 */
export function FormChoice<T extends string>({
  label,
  value,
  options,
  onChange,
  testID,
  bare,
  first = true,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string; detail?: string }[]
  onChange: (value: T) => void
  testID: string
  bare?: boolean
  first?: boolean
}) {
  const [open, setOpen] = useState(false)
  const content = (
    <>
      <SelectRow
        first={first}
        label={label}
        value={options.find((o) => o.value === value)?.label ?? translate("actions:choose")}
        testID={testID}
        expanded={open}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <OptionList
          inset
          value={value}
          options={options}
          testID={testID}
          onChange={(next) => {
            onChange(next)
            setOpen(false)
          }}
        />
      )}
    </>
  )
  return bare ? content : <RowGroup>{content}</RowGroup>
}

export function ScheduleDateField({
  label,
  value,
  onChange,
  testID,
  timeZone = "America/Toronto",
  first = true,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  testID: string
  timeZone?: string
  first?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(value.slice(0, 7))
  const today = dateInZone(new Date(), timeZone)
  const date = new Date(`${month}-01T12:00:00Z`)
  const days = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  function moveMonth(offset: number) {
    setMonth(
      new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1))
        .toISOString()
        .slice(0, 7),
    )
  }
  return (
    <>
      <SelectRow
        first={first}
        label={label}
        value={
          value === today
            ? translate("schedule:today", { date: shortDate(value) })
            : shortDate(value)
        }
        testID={testID}
        accessibilityLabel={`${label}, ${shortDate(value)}`}
        expanded={open}
        onPress={() => {
          setOpen(!open)
          if (validDate(value)) setMonth(value.slice(0, 7))
        }}
      />
      {open && (
        <View style={$calendar}>
          <View style={$monthRow}>
            <Pressable
              testID={`${testID}-previous`}
              accessibilityRole="button"
              accessibilityLabel={translate("schedule:previous")}
              onPress={() => moveMonth(-1)}
              style={$monthButton}
            >
              <View style={$flip}>
                <Icon icon="caretRight" size={16} color={world.ink} />
              </View>
            </Pressable>
            <Text
              style={$monthTitle}
              weight="semiBold"
              text={new Intl.DateTimeFormat(currentLanguage(), {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(date)}
            />
            <Pressable
              testID={`${testID}-next`}
              accessibilityRole="button"
              accessibilityLabel={translate("schedule:next")}
              onPress={() => moveMonth(1)}
              style={$monthButton}
            >
              <Icon icon="caretRight" size={16} color={world.ink} />
            </Pressable>
          </View>
          <View style={$grid}>
            {Array.from({ length: 7 }, (_, index) => weekdayLabel(index, "narrow")).map(
              (day, index) => (
                <View style={$weekday} key={`${day}-${index}`}>
                  <Text size="xs" text={day} style={formStyles.hint} />
                </View>
              ),
            )}
            {Array.from({ length: date.getUTCDay() }, (_, index) => (
              <View key={`blank-${index}`} style={$day} />
            ))}
            {Array.from({ length: days }, (_, index) => {
              const day = `${month}-${String(index + 1).padStart(2, "0")}`
              const selected = value === day
              const past = day < today
              return (
                <Pressable
                  key={day}
                  testID={`${testID}-${day}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${shortDate(day)}${day === today ? translate("schedule:todaySuffix") : ""}`}
                  accessibilityState={{ selected, disabled: past }}
                  disabled={past}
                  style={$day}
                  onPress={() => {
                    onChange(day)
                    setOpen(false)
                  }}
                >
                  <View style={[$dayInner, day === today && $today, selected && $daySelected]}>
                    <Text
                      text={String(index + 1)}
                      weight={selected || day === today ? "semiBold" : "normal"}
                      style={{
                        color: selected ? world.onForest : past ? world.line : world.text,
                      }}
                    />
                  </View>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}
    </>
  )
}

function ScheduleTimeField({
  label,
  value,
  onChange,
  testID,
  after,
}: {
  label: string
  value: string
  onChange: (time: string) => void
  testID: string
  after?: string
}) {
  const [open, setOpen] = useState(false)
  const scroll = useRef<ScrollView>(null)
  const options = timeOptions(after)
  const selectedIndex = options.findIndex((option) => option.value === value)
  return (
    <>
      <SelectRow
        label={label}
        value={after && value === "00:00" ? translate("schedule:midnight") : timeLabel(value)}
        testID={testID}
        expanded={open}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <ScrollView
          ref={scroll}
          testID={`${testID}-list`}
          nestedScrollEnabled
          style={$timeList}
          onContentSizeChange={() =>
            scroll.current?.scrollTo({ y: Math.max(0, selectedIndex * 44 - 88), animated: false })
          }
        >
          {options.map((option) => {
            const selected = option.value === value
            return (
              <Pressable
                key={option.value}
                testID={`${testID}-${option.value.replace(":", "")}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
                style={[$timeOption, selected && { backgroundColor: world.meadow }]}
              >
                <Text
                  text={option.label}
                  weight={selected ? "semiBold" : "normal"}
                  style={{ color: world.ink }}
                />
                {selected && <Icon icon="check" size={16} color={world.forest} />}
              </Pressable>
            )
          })}
        </ScrollView>
      )}
    </>
  )
}

/**
 * When a scheduled milestone happens: once or on repeat, on which day, and the window
 * in which members can check in. The milestone's name and amount live with the caller.
 */
export function MilestoneScheduleFields({
  value,
  onChange,
}: {
  value: ScheduleForm
  onChange: (value: ScheduleForm) => void
}) {
  const update = <K extends keyof ScheduleForm>(key: K, next: ScheduleForm[K]) =>
    onChange({ ...value, [key]: next })
  const repeats = value.repeat !== "none"
  const repeatChoices = repeatOptions(value.startDate).map((o) =>
    o.value === "none" ? { ...o, label: translate("schedule:noRepeat") } : o,
  )
  return (
    <View style={$fields}>
      <RowGroup>
        <ScheduleDateField
          label={repeats ? translate("schedule:starts") : translate("schedule:date")}
          testID="schedule-start-date"
          value={value.startDate}
          timeZone={value.timeZone}
          onChange={(v) => update("startDate", v)}
        />
        <FormChoice<RepeatOption>
          bare
          first={false}
          label={translate("schedule:repeats")}
          testID="schedule-repeat"
          value={value.repeat}
          options={repeatChoices}
          onChange={(v) => update("repeat", v)}
        />
        <ScheduleTimeField
          label={translate("schedule:opens")}
          testID="schedule-start-time"
          value={value.startTime}
          onChange={(v) => update("startTime", v)}
        />
        <ScheduleTimeField
          label={translate("schedule:closes")}
          testID="schedule-end-time"
          value={value.endTime}
          after={value.startTime}
          onChange={(v) => update("endTime", v)}
        />
        {repeats && (
          <FormChoice<ScheduleForm["end"]>
            bare
            first={false}
            label={translate("schedule:ends")}
            testID="schedule-end"
            value={value.end}
            options={[
              { value: "never", label: translate("schedule:never") },
              { value: "date", label: translate("schedule:onDate") },
              { value: "count", label: translate("schedule:after") },
            ]}
            onChange={(v) => update("end", v)}
          />
        )}
        {repeats && value.end === "date" && (
          <ScheduleDateField
            first={false}
            label={translate("schedule:lastDate")}
            testID="schedule-until"
            value={value.until}
            timeZone={value.timeZone}
            onChange={(v) => update("until", v)}
          />
        )}
        {repeats && value.end === "count" && (
          <View style={$countRow}>
            <Text text={translate("schedule:times")} style={$rowLabel} />
            <TextInput
              testID="schedule-count"
              accessibilityLabel={translate("schedule:timesLabel")}
              value={value.count}
              keyboardType="number-pad"
              onChangeText={(v) => update("count", v)}
              style={$countInput}
              selectionColor={world.forest}
            />
          </View>
        )}
      </RowGroup>
      <View style={$hints}>
        <Text style={formStyles.hint} text={windowHint(value)} testID="schedule-window-hint" />
        {repeats && <Text style={formStyles.hint} text={milestoneHelp(value)} />}
        <Text
          style={formStyles.hint}
          testID="schedule-timezone"
          text={translate("schedule:timezone", { zone: value.timeZone })}
        />
      </View>
    </View>
  )
}

/** A labelled single-line number input sitting on its own, for amounts and targets. */
export function NumberField({
  label,
  value,
  onChangeText,
  testID,
  unit,
  optional,
  hint,
}: {
  label: string
  value: string
  onChangeText: (value: string) => void
  testID: string
  unit?: string
  optional?: boolean
  hint?: string
}) {
  return (
    <View style={$numberField}>
      <FieldLabel label={label} optional={optional} />
      <View style={$numberWrap}>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          keyboardType="decimal-pad"
          onChangeText={onChangeText}
          style={$numberInput}
          selectionColor={world.forest}
        />
        {!!unit && <Text text={unit} style={$unit} />}
      </View>
      {!!hint && <Text text={hint} style={formStyles.hint} />}
    </View>
  )
}

const $fields: ViewStyle = { gap: 12 }
const $hints: ViewStyle = { gap: 4 }
const $rowLabel: TextStyle = { color: world.text, fontSize: 15, lineHeight: 21 }
const $flip: ViewStyle = { transform: [{ rotate: "180deg" }] }
const $monthRow: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 8 }
const $monthTitle: TextStyle = {
  flex: 1,
  textAlign: "center",
  color: world.ink,
  fontSize: 15,
  lineHeight: 22,
}
const $monthButton: ViewStyle = {
  width: 40,
  height: 40,
  alignItems: "center",
  justifyContent: "center",
  borderRadius: worldShape.radius,
}
const $grid: ViewStyle = { flexDirection: "row", flexWrap: "wrap" }
const $weekday: ViewStyle = { width: "14.2857%", alignItems: "center", paddingBottom: 4 }
const $day: ViewStyle = {
  width: "14.2857%",
  height: 42,
  alignItems: "center",
  justifyContent: "center",
}
const $dayInner: ViewStyle = {
  width: 36,
  height: 36,
  borderRadius: 18,
  alignItems: "center",
  justifyContent: "center",
}
const $today: ViewStyle = { borderWidth: 1, borderColor: world.leaf }
const $daySelected: ViewStyle = { backgroundColor: world.forest, borderColor: world.forest }
const $calendar: ViewStyle = {
  backgroundColor: world.paper,
  gap: 8,
  borderTopWidth: worldShape.border,
  borderColor: world.line,
  padding: 10,
}
const $timeOption: ViewStyle = {
  height: 44,
  paddingHorizontal: 14,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
}
const $timeList: ViewStyle = {
  backgroundColor: world.paper,
  maxHeight: 220,
  borderTopWidth: worldShape.border,
  borderColor: world.line,
}
const $countRow: ViewStyle = {
  minHeight: 50,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 14,
  borderTopWidth: worldShape.border,
  borderColor: world.line,
}
const $countInput: TextStyle = {
  minWidth: 64,
  textAlign: "right",
  color: world.ink,
  fontSize: 15,
  fontFamily: "spaceGroteskMedium",
  paddingVertical: 8,
}
const $numberField: ViewStyle = { gap: 8 }
const $numberWrap: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: world.highlight,
  borderColor: world.line,
  borderWidth: worldShape.border,
  borderRadius: worldShape.radius,
  minHeight: worldShape.control,
  paddingHorizontal: 14,
  gap: 8,
}
const $numberInput: TextStyle = {
  flex: 1,
  color: world.ink,
  fontSize: 16,
  fontFamily: "spaceGroteskMedium",
  paddingVertical: 10,
}
const $unit: TextStyle = { color: world.muted, fontSize: 15, lineHeight: 21 }

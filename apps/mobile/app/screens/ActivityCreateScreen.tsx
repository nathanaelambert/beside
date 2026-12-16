import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Pressable, TextStyle, View, ViewStyle } from "react-native"
import type { ApiState } from "@beside/api-client"

import {
  ActivityWorldHeader,
  activityWorldStyles,
  WorldButton as Button,
  WorldTextField as TextField,
} from "@/components/ActivityWorld"
import { MilestoneDraftFields } from "@/components/MilestoneDraftFields"
import { NumberField } from "@/components/MilestoneScheduleFields"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import {
  ChoiceChips,
  Disclosure,
  FormSection,
  formStyles,
  StepDots,
  StickyFooter,
} from "@/components/WorldForm"
import { activityIdea } from "@/i18n/catalog"
import { useLanguage } from "@/i18n/language"
import { serverMessage } from "@/i18n/serverMessage"
import { translate } from "@/i18n/translate"
import { unitLabel } from "@/i18n/units"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { world } from "@/theme/world"
import { draftToRequest, initialMilestoneDraft } from "@/utils/milestoneDraft"
import { firstName, meadowCounts } from "@/utils/rewardChoice"

/** The template that stands for "no template": a flexible project in steps. */
const SCRATCH = "custom-project"
/** Ideas shown before "More ideas". */
const IDEAS_SHOWN = 5

export function ActivityCreateScreen({ navigation, route }: AppStackScreenProps<"ActivityCreate">) {
  useLanguage()
  const [data, setData] = useState<ApiState>()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [error, setError] = useState("")
  const [nameError, setNameError] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [templateId, setTemplateId] = useState(SCRATCH)
  const [allIdeas, setAllIdeas] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [target, setTarget] = useState("")
  const [step, setStep] = useState<"activity" | "milestone">("activity")
  const [draft, setDraft] = useState(() => initialMilestoneDraft())
  const [saving, setSaving] = useState(false)
  const [createdActivityId, setCreatedActivityId] = useState<string>()
  const savingRef = useRef(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const template = data?.activityTemplates.find((t) => t.id === templateId)
  const homebase = data?.connections.find((c) => c.id === route.params.connectionId)
  // Creating an activity joins every member, and a planned reward waits on all of them.
  const rosterNames =
    data?.memberships
      .filter((m) => m.connectionId === route.params.connectionId)
      .map((m) => data.users.find((u) => u.id === m.userId)?.name)
      .filter((name): name is string => !!name)
      .map(firstName) ?? []

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError("")
    besideApi
      .state()
      .then((state) => {
        if (!active) return
        setData(state)
        setTemplateId((current) =>
          state.activityTemplates.some((t) => t.id === current)
            ? current
            : (state.activityTemplates[0]?.id ?? ""),
        )
      })
      .catch((e: unknown) => {
        if (active) setLoadError(serverMessage(e, "activity:ideasError"))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [loadAttempt])

  function chooseTemplate(id: string) {
    setTemplateId(id)
    setTarget("")
  }

  /** The personal goal: what someone typed, else the template's own suggestion. */
  function goal() {
    return goalOpen && target.trim() ? Number(target) : (template?.target ?? 1)
  }

  function next() {
    if (!name.trim()) {
      setNameError(translate("activity:missingName"))
      return
    }
    if (!template || !homebase) {
      setError(translate("activity:missingBase"))
      return
    }
    const value = goal()
    if (!Number.isFinite(value) || value <= 0) {
      setError(translate("activity:invalidGoal"))
      return
    }
    setError("")
    setNameError("")
    setStep("milestone")
  }

  async function ensureActivity() {
    if (createdActivityId) return createdActivityId
    const result = await besideApi.createActivity({
      templateId,
      name: name.trim(),
      description: descriptionOpen ? description.trim() : "",
      connectionId: route.params.connectionId,
      subjectIds: [],
      target: goal(),
    })
    setCreatedActivityId(result.entityId)
    return result.entityId
  }

  async function save(withMilestone: boolean) {
    if (savingRef.current) return
    setError("")
    let request
    if (withMilestone) {
      try {
        request = draftToRequest(draft, name)
      } catch (e) {
        setError((e as Error).message)
        return
      }
    }
    savingRef.current = true
    setSaving(true)
    try {
      const activityId = await ensureActivity()
      if (request?.kind === "schedule") await besideApi.createSchedule(activityId, request.input)
      else if (request) await besideApi.createMilestone({ ...request.input, activityId })
      navigation.replace("ActivityDetail", { activityId })
    } catch (e) {
      setError(serverMessage(e, "activity:saveError"))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const ideas = (data?.activityTemplates ?? []).filter((t) => t.id !== SCRATCH)
  const selectedIdeaIndex = ideas.findIndex((t) => t.id === templateId)
  const shownIdeas = allIdeas ? ideas : ideas.slice(0, Math.max(IDEAS_SHOWN, selectedIdeaIndex + 1))
  const unit = template?.unit ?? "steps"

  return (
    <View style={activityWorldStyles.root}>
      <ActivityWorldHeader
        chevron={step === "milestone" && !createdActivityId}
        text={
          step === "milestone" && !createdActivityId
            ? translate("actions:back")
            : translate("actions:cancel")
        }
        onPress={
          saving
            ? undefined
            : () => {
                if (createdActivityId)
                  navigation.replace("ActivityDetail", { activityId: createdActivityId })
                else if (step === "milestone") {
                  setStep("activity")
                  setError("")
                } else navigation.goBack()
              }
        }
        right={
          step === "milestone"
            ? {
                text: translate("activity:skip"),
                testID: "milestone-skip",
                onPress: saving ? undefined : () => void save(false),
              }
            : undefined
        }
      />
      <Screen
        key={step}
        preset="scroll"
        safeAreaEdges={[]}
        backgroundColor={world.paper}
        contentContainerStyle={[activityWorldStyles.content, $content]}
      >
        {loading ? (
          <ActivityIndicator
            color={world.forest}
            accessibilityLabel={translate("activity:loadingIdeas")}
          />
        ) : !data ? (
          <>
            <Text text={loadError} accessibilityRole="alert" style={activityWorldStyles.error} />
            <Button
              text={translate("actions:retry")}
              onPress={() => setLoadAttempt((n) => n + 1)}
            />
          </>
        ) : step === "activity" ? (
          <>
            <View style={$heading}>
              <StepDots step={1} total={2} />
              <Text
                text={translate("activity:create")}
                weight="semiBold"
                style={activityWorldStyles.title}
              />
              <Text
                text={translate("activity:together", {
                  home: homebase?.name ?? translate("activity:homeLower"),
                })}
                style={activityWorldStyles.body}
              />
            </View>
            <View style={$field}>
              <TextField
                label={translate("actions:name")}
                testID="activity-name"
                value={name}
                maxLength={200}
                autoCorrect={false}
                spellCheck={false}
                onChangeText={(v) => {
                  setName(v)
                  if (nameError) setNameError("")
                }}
                placeholder={translate("activity:nameHint")}
                status={nameError ? "error" : undefined}
                inputWrapperStyle={nameError ? $inputError : undefined}
                returnKeyType="next"
                onSubmitEditing={next}
              />
              {!!nameError && (
                <Text
                  text={nameError}
                  testID="activity-name-error"
                  accessibilityRole="alert"
                  style={formStyles.error}
                />
              )}
            </View>

            <FormSection
              title={translate("activity:startFrom")}
              hint={translate("activity:ideasHint")}
            >
              <ChoiceChips
                testID="activity-template"
                value={templateId}
                onChange={chooseTemplate}
                options={[
                  { value: SCRATCH, label: translate("activity:scratch"), lead: "✦" },
                  ...shownIdeas.map((t) => ({ value: t.id, label: activityIdea(t).name })),
                ]}
              />
              {!allIdeas && ideas.length > shownIdeas.length && (
                <Pressable
                  testID="activity-template-more"
                  accessibilityRole="button"
                  onPress={() => setAllIdeas(true)}
                  style={$more}
                >
                  <Text
                    text={translate("activity:moreIdeas", {
                      amount: ideas.length - shownIdeas.length,
                    })}
                    style={formStyles.link}
                  />
                </Pressable>
              )}
              {template && template.id !== SCRATCH && (
                <Text
                  text={translate("activity:idea", {
                    description: activityIdea(template).description,
                    unit: unitLabel(template.unit),
                  })}
                  style={formStyles.hint}
                  testID="activity-template-hint"
                />
              )}
            </FormSection>

            <View style={$extras}>
              <Disclosure
                testID="activity-description"
                title={translate("activity:addDescription")}
                summary={translate("activity:purpose")}
                open={descriptionOpen}
                onToggle={() => setDescriptionOpen(!descriptionOpen)}
                removeLabel={translate("actions:remove")}
              >
                <TextField
                  testID="activity-description-input"
                  accessibilityLabel={translate("activity:description")}
                  value={description}
                  maxLength={2000}
                  multiline
                  autoFocus
                  placeholder={translate("activity:example")}
                  onChangeText={setDescription}
                />
              </Disclosure>
              <Disclosure
                testID="activity-goal"
                title={translate("activity:setGoal")}
                summary={translate("activity:target", { unit: unitLabel(unit) })}
                open={goalOpen}
                onToggle={() => setGoalOpen(!goalOpen)}
                removeLabel={translate("actions:remove")}
              >
                <NumberField
                  label={translate("activity:goal")}
                  testID="activity-target"
                  value={target}
                  unit={unitLabel(unit)}
                  onChangeText={setTarget}
                  hint={translate("activity:defaultGoal", {
                    amount: template?.target ?? 1,
                    unit: unitLabel(unit, template?.target ?? 1),
                  })}
                />
              </Disclosure>
            </View>
            {!!error && (
              <Text text={error} accessibilityRole="alert" style={activityWorldStyles.error} />
            )}
          </>
        ) : (
          <>
            <View style={$heading}>
              <StepDots step={2} total={2} />
              <Text
                text={translate("activity:first")}
                weight="semiBold"
                style={activityWorldStyles.title}
              />
              <Text text={translate("activity:milestoneHint")} style={activityWorldStyles.body} />
              {createdActivityId && (
                <Text
                  text={translate("activity:saved", { name: name.trim() })}
                  style={activityWorldStyles.muted}
                />
              )}
            </View>
            <MilestoneDraftFields
              value={draft}
              onChange={setDraft}
              unit={unit}
              fallbackName={name.trim()}
              items={data.rewardItems}
              counts={meadowCounts(data, route.params.connectionId)}
              rosterNames={rosterNames}
              proposerNote={rosterNames.length > 1 ? translate("activity:proposed") : undefined}
              disabled={saving}
            />
            {!!error && (
              <Text
                text={error}
                testID="activity-save-error"
                accessibilityRole="alert"
                style={activityWorldStyles.error}
              />
            )}
          </>
        )}
      </Screen>
      {!!data && (
        <StickyFooter>
          {step === "activity" ? (
            <Button
              text={translate("activity:nextMilestone")}
              testID="activity-next"
              preset="reversed"
              onPress={next}
            />
          ) : (
            <Button
              text={
                saving
                  ? translate("actions:saving")
                  : createdActivityId
                    ? translate("activity:saveMilestone")
                    : translate("activity:submit")
              }
              testID="activity-save"
              preset="reversed"
              disabled={saving}
              onPress={() => void save(true)}
            />
          )}
        </StickyFooter>
      )}
    </View>
  )
}

const $content: ViewStyle = { gap: 28, paddingTop: 4, paddingBottom: 40 }
const $heading: ViewStyle = { gap: 8 }
const $field: ViewStyle = { gap: 6 }
const $extras: ViewStyle = { gap: 10 }
const $more: ViewStyle = { alignSelf: "flex-start", paddingVertical: 4 }
const $inputError: ViewStyle & TextStyle = { borderColor: world.error }

import type { EffectCallback } from "react"
import { ApiError, type ApiState, type MilestoneNotes } from "@beside/api-client"
import { rewardItems } from "@beside/rewards"
import { fireEvent, render, waitFor, within } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { ThemeProvider } from "@/theme/context"
import { clear } from "@/utils/storage"

import { ActivityCreateScreen } from "./ActivityCreateScreen"
import { ActivityDetailScreen } from "./ActivityDetailScreen"

jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useFocusEffect: (effect: EffectCallback) => require("react").useEffect(effect, [effect]),
}))
jest.mock("@/components/iso-world/IsoWorldCanvas", () => ({ IsoWorldCanvas: () => null }))
jest.mock("@/components/MilestoneReward", () => ({
  MilestoneReward: () => null,
  RewardLanded: () => null,
}))
jest.mock("@/components/BesideMark", () => ({
  PixelArtSprite: () => null,
  snapScale: (scale: number) => scale,
}))
jest.mock("@/components/Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("@/utils/storage", () => {
  const values = new Map<string, string>()
  return {
    loadString: (key: string) => values.get(key),
    saveString: (key: string, value: string) => values.set(key, value),
    clear: () => values.clear(),
  }
})
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "alice" } }) }))
jest.mock("@/services/api/beside", () => ({
  besideApi: {
    state: jest.fn(),
    schedules: jest.fn(),
    rewardAgreements: jest.fn(),
    homebaseGarden: jest.fn(),
    createMilestone: jest.fn(),
    createActivity: jest.fn(),
    milestoneNotes: jest.fn(),
    saveMilestoneNote: jest.fn(),
    deleteMilestoneNote: jest.fn(),
    recordLog: jest.fn(),
  },
}))

const at = "2026-11-20T10:00:00.000Z"
const snapshot: ApiState = {
  version: 3,
  serverTime: at,
  users: [
    { id: "alice", name: "Alice", color: "moss" },
    { id: "bob", name: "Bob", color: "blue" },
  ],
  connections: [{ id: "island", name: "Our island" }],
  memberships: ["alice", "bob"].map((userId) => ({ id: userId, userId, connectionId: "island" })),
  subjectTemplates: [],
  activityTemplates: [],
  subjects: [],
  activities: [
    {
      id: "reading",
      name: "Book club",
      description: "",
      connectionId: "island",
      creatorUserId: "alice",
      templateId: "read-book",
      category: "reading",
      progressMode: "sum",
      unit: "pages",
      createdAt: at,
    },
  ],
  activitySubjects: [],
  participations: ["alice", "bob"].map((userId) => ({
    id: userId,
    userId,
    activityId: "reading",
    target: 1,
    status: "active",
  })),
  milestones: [
    {
      id: "first-read",
      activityId: "reading",
      parentId: "joined",
      name: "Finish the first book",
      kind: "achievement",
      quantity: 1,
      policy: "paced",
      startAt: "2026-11-19T10:00:00.000Z",
      endAt: "2026-11-19T12:00:00.000Z",
      createdAt: at,
      rewardId: "cottage",
      upgradeRewardId: null,
      upgradeRequiredUserIds: [],
      upgradeCreditedAt: null,
    },
  ],
  rewards: [
    {
      id: "cottage",
      homebaseId: "island",
      itemId: "cozy-cottage",
      requiredUserIds: ["alice", "bob"],
      obtainedAt: "2026-11-19T11:00:00.000Z",
      upgradeCount: 0,
      buildReadyAt: null,
    },
  ],
  rewardItems,
  logs: [],
  logShares: [],
  contributions: [],
  events: [],
  deliveries: [],
}

beforeEach(() => {
  jest.clearAllMocks()
  clear()
  jest.mocked(besideApi.state).mockResolvedValue(snapshot)
  jest.mocked(besideApi.schedules).mockResolvedValue([])
  jest.mocked(besideApi.rewardAgreements).mockResolvedValue([])
  jest.mocked(besideApi.homebaseGarden).mockResolvedValue({
    layoutId: "meadow-v1",
    expansions: [],
    oak: null,
    rewards: [],
  })
  jest.mocked(besideApi.milestoneNotes).mockResolvedValue([])
  jest
    .mocked(besideApi.createMilestone)
    .mockResolvedValue({ entityId: "second-read", duplicate: false })
})

function openActivity() {
  const props = {
    route: { params: { activityId: "reading" } },
    navigation: { navigate: jest.fn(), goBack: jest.fn() },
  } as unknown as AppStackScreenProps<"ActivityDetail">
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <ThemeProvider>
        <ActivityDetailScreen {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  )
}

it("leaves island visitors out of the activity attendee list", async () => {
  jest.mocked(besideApi.state).mockResolvedValue({
    ...snapshot,
    users: [...snapshot.users, { id: "guest", name: "Sage", color: "rose" }],
    memberships: [
      ...snapshot.memberships,
      { id: "guest-member", userId: "guest", connectionId: "island" },
    ],
  })
  const screen = openActivity()
  const members = within(await screen.findByTestId("activity-members-section"))
  expect(members.getByLabelText("Alice")).toBeTruthy()
  expect(members.getByLabelText("Bob")).toBeTruthy()
  expect(members.queryByLabelText("Sage")).toBeNull()
})

it.each([
  { itemId: null, upgradeRewardId: "cottage" },
  { itemId: "sunflower", upgradeRewardId: null },
  { itemId: null, upgradeRewardId: null },
])("plans a new milestone on a finished activity with reward choice %j", async (choice) => {
  const screen = openActivity()
  fireEvent.press(await screen.findByTestId("activity-plan-milestone"))
  // Saving without a name explains what's missing instead of greying the button out.
  fireEvent.press(screen.getByTestId("plan-milestone-save"))
  expect(screen.getByTestId("reward-change-error")).toHaveTextContent("Give this milestone a name.")
  expect(besideApi.createMilestone).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByLabelText("Milestone name"), "Read the sequel")
  fireEvent.changeText(screen.getByTestId("plan-milestone-quantity"), "2")
  // Rewards stay folded away until someone asks for one.
  expect(screen.queryByTestId("reward-picker")).toBeNull()
  if (choice.upgradeRewardId) {
    fireEvent.press(screen.getByTestId("plan-milestone-reward-toggle"))
    fireEvent.press(screen.getByTestId("reward-choice-mode-upgrade"))
    fireEvent.press(screen.getByTestId("reward-upgrade-option-cottage"))
  } else if (choice.itemId) {
    fireEvent.press(screen.getByTestId("plan-milestone-reward-toggle"))
    // A one-off milestone opens on the suggested Landmarks; flowers live under Collections.
    fireEvent.press(screen.getByTestId("reward-role-collection"))
    fireEvent.press(screen.getByTestId("reward-option-sunflower"))
  }
  fireEvent.press(screen.getByTestId("plan-milestone-save"))
  await waitFor(
    () => {
      expect(besideApi.createMilestone).toHaveBeenCalledTimes(1)
      expect(besideApi.createMilestone).toHaveBeenCalledWith({
        activityId: "reading",
        parentId: null,
        name: "Read the sequel",
        quantity: 2,
        policy: "open",
        startAt: null,
        endAt: null,
        ...choice,
      })
      expect(screen.queryByTestId("plan-milestone-save")).toBeNull()
      expect(besideApi.state).toHaveBeenCalledTimes(2)
    },
    { timeout: 5000 },
  )
})

it("keeps the accessible name, quantity and reward choice after a failed save", async () => {
  jest
    .mocked(besideApi.createMilestone)
    .mockRejectedValueOnce(new Error("The garden is unavailable. Try again."))
  const screen = openActivity()
  fireEvent.press(await screen.findByTestId("activity-plan-milestone"))
  fireEvent.changeText(screen.getByLabelText("Milestone name"), "Read the sequel")
  fireEvent.changeText(screen.getByTestId("plan-milestone-quantity"), "2")
  fireEvent.press(screen.getByTestId("plan-milestone-reward-toggle"))
  fireEvent.press(screen.getByTestId("reward-choice-mode-upgrade"))
  fireEvent.press(screen.getByTestId("reward-upgrade-option-cottage"))
  fireEvent.press(screen.getByTestId("plan-milestone-save"))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The garden is unavailable. Try again.",
  )
  expect(screen.getByLabelText("Milestone name")).toHaveDisplayValue("Read the sequel")
  expect(screen.getByTestId("plan-milestone-quantity")).toHaveDisplayValue("2")
  expect(screen.getByTestId("reward-upgrade-option-cottage")).toBeChecked()
  expect(screen.getByTestId("plan-milestone-save")).toBeEnabled()
  expect(besideApi.state).toHaveBeenCalledTimes(1)
})

it("only lists eligible upgrade targets when a co-earner has left the activity", async () => {
  const soloReward = {
    ...snapshot.rewards[0]!,
    id: "solo",
    itemId: "sunflower",
    requiredUserIds: ["alice"],
  }
  jest.mocked(besideApi.state).mockResolvedValue({
    ...snapshot,
    participations: snapshot.participations.map((person) =>
      person.userId === "bob" ? { ...person, status: "left" } : person,
    ),
    rewards: [...snapshot.rewards, soloReward],
  })
  const screen = openActivity()
  fireEvent.press(await screen.findByTestId("activity-plan-milestone"))
  fireEvent.changeText(screen.getByLabelText("Milestone name"), "Read the sequel")
  fireEvent.press(screen.getByTestId("plan-milestone-reward-toggle"))
  fireEvent.press(screen.getByTestId("reward-choice-mode-upgrade"))
  expect(screen.getByTestId("reward-upgrade-option-solo")).toBeTruthy()
  expect(screen.queryByTestId("reward-upgrade-option-cottage")).toBeNull()
  fireEvent.press(screen.getByTestId("plan-milestone-save"))
  expect(screen.getByTestId("reward-change-error")).toHaveTextContent(
    "Choose a reward to upgrade, or remove the reward.",
  )
  expect(besideApi.createMilestone).not.toHaveBeenCalled()
})

describe("milestone linked notes", () => {
  const openMilestone = {
    ...snapshot.milestones[0]!,
    id: "tonight",
    name: "Tonight's chapter",
    startAt: "2026-11-20T09:00:00.000Z",
    endAt: "2026-11-20T23:00:00.000Z",
    rewardId: null,
  }
  const log = (
    milestoneId: string,
    authorUserId: string,
    isSuccess = true,
  ): ApiState["logs"][number] => ({
    id: `${milestoneId}-${authorUserId}`,
    milestoneId,
    authorUserId,
    isSuccess,
    subjectId: null,
    category: "reading",
    title: "I was there",
    quantity: 0,
    unit: "pages",
    durationMinutes: 0,
    occurredAt: at,
    origin: "manual",
    externalKey: `attendance:${milestoneId}`,
    createdAt: at,
  })
  const note = (authorUserId: string, body: string) => ({
    authorUserId,
    body,
    createdAt: at,
    updatedAt: at,
  })
  const summary = (
    milestoneId: string,
    notes: MilestoneNotes["notes"],
    unlocked = true,
  ): MilestoneNotes => ({
    milestoneId,
    noteCount: notes.length,
    unlocked,
    notes: unlocked ? notes : [],
  })
  function withState(logs: ApiState["logs"]) {
    jest.mocked(besideApi.state).mockResolvedValue({
      ...snapshot,
      milestones: [...snapshot.milestones, openMilestone],
      logs,
    })
  }

  it("hides note buttons before check-in and shows a teaser count", async () => {
    withState([])
    jest
      .mocked(besideApi.milestoneNotes)
      .mockResolvedValue([{ milestoneId: "tonight", noteCount: 2, unlocked: false, notes: [] }])
    const screen = openActivity()
    expect(await screen.findByTestId("milestone-notes-teaser")).toHaveTextContent(
      "2 notes are waiting for you here. Finish this to read them.",
    )
    expect(screen.queryByTestId("milestone-add-note")).toBeNull()
    expect(screen.queryByTestId("milestone-view-notes")).toBeNull()
  })

  it("shows note buttons as soon as the check-in succeeds", async () => {
    withState([])
    jest.mocked(besideApi.recordLog).mockResolvedValue({ entityId: "log", duplicate: false })
    const screen = openActivity()
    fireEvent.press(await screen.findByTestId("milestone-log-success"))
    expect(await screen.findByTestId("milestone-add-note")).toHaveTextContent(/Leave a note/)
    // With nobody else's notes, there's nothing to read yet.
    expect(screen.queryByTestId("milestone-view-notes")).toBeNull()
  })

  it("hides note controls when the notes fetch fails", async () => {
    withState([log("tonight", "alice")])
    jest.mocked(besideApi.milestoneNotes).mockRejectedValue(new Error("offline"))
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {})
    const screen = openActivity()
    expect(await screen.findByTestId("milestone-done")).toBeTruthy()
    expect(screen.queryByTestId("milestone-add-note")).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it("lists other people's notes with their names, and former members", async () => {
    withState([log("tonight", "alice")])
    jest
      .mocked(besideApi.milestoneNotes)
      .mockResolvedValue([
        summary("tonight", [
          note("bob", "Loved the ending"),
          note("alice", "Mine"),
          note("carol", "Bring tea"),
        ]),
      ])
    const screen = openActivity()
    const view = await screen.findByTestId("milestone-view-notes")
    expect(view).toHaveTextContent("Read 2 notes")
    expect(screen.getByTestId("milestone-add-note")).toHaveTextContent("Edit my note")
    fireEvent.press(view)
    const list = within(screen.getByTestId("linked-notes-list"))
    expect(list.getByText("Bob")).toBeTruthy()
    expect(list.getByText("Loved the ending")).toBeTruthy()
    expect(list.getByText("Former member")).toBeTruthy()
    expect(list.queryByText("Mine")).toBeNull()
    fireEvent.press(screen.getByTestId("linked-notes-close"))
    await waitFor(() => expect(screen.queryByTestId("linked-notes-list")).toBeNull())
  })

  it("saves a note and updates the summary without refetching", async () => {
    withState([log("tonight", "alice")])
    jest
      .mocked(besideApi.saveMilestoneNote)
      .mockResolvedValue(summary("tonight", [note("alice", "Great night")]))
    const screen = openActivity()
    fireEvent.press(await screen.findByTestId("milestone-add-note"))
    fireEvent.changeText(screen.getByTestId("linked-note-input"), "Great night")
    expect(screen.getByTestId("linked-note-save")).toBeEnabled()
    fireEvent.press(screen.getByTestId("linked-note-save"))
    await waitFor(() => expect(besideApi.saveMilestoneNote).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByTestId("linked-note-input")).toBeNull())
    expect(besideApi.saveMilestoneNote).toHaveBeenCalledWith("tonight", { body: "Great night" })
    expect(screen.getByTestId("milestone-add-note")).toHaveTextContent("Edit my note")
    expect(screen.queryByTestId("milestone-view-notes")).toBeNull()
    expect(besideApi.milestoneNotes).toHaveBeenCalledTimes(1)
  })

  it("explains a 403 inside the editor and keeps the draft", async () => {
    withState([log("tonight", "alice")])
    jest
      .mocked(besideApi.saveMilestoneNote)
      .mockRejectedValue(new ApiError(403, "Reach this milestone before writing a note."))
    const screen = openActivity()
    fireEvent.press(await screen.findByTestId("milestone-add-note"))
    fireEvent.changeText(screen.getByTestId("linked-note-input"), "Hello")
    fireEvent.press(screen.getByTestId("linked-note-save"))
    expect(await screen.findByTestId("linked-note-error")).toHaveTextContent(
      "Check in to this milestone before leaving a note.",
    )
    expect(screen.getByTestId("linked-note-input")).toHaveDisplayValue("Hello")
  })

  it("deletes my note from the editor", async () => {
    withState([log("tonight", "alice")])
    jest
      .mocked(besideApi.milestoneNotes)
      .mockResolvedValue([summary("tonight", [note("alice", "Mine")])])
    jest.mocked(besideApi.deleteMilestoneNote).mockResolvedValue(summary("tonight", []))
    const screen = openActivity()
    fireEvent.press(await screen.findByTestId("milestone-add-note"))
    expect(screen.getByTestId("linked-note-input")).toHaveDisplayValue("Mine")
    fireEvent.press(screen.getByTestId("linked-note-delete"))
    fireEvent.press(screen.getByTestId("linked-note-delete-confirm"))
    await waitFor(() => expect(besideApi.deleteMilestoneNote).toHaveBeenCalledWith("tonight"))
    await waitFor(() => expect(screen.queryByTestId("linked-note-input")).toBeNull())
    expect(screen.getByTestId("milestone-add-note")).toHaveTextContent(/Leave a note/)
  })

  it("lists closed milestones I reached under DONE", async () => {
    withState([log("first-read", "alice"), log("tonight", "bob")])
    jest
      .mocked(besideApi.milestoneNotes)
      .mockResolvedValue([
        summary("first-read", [note("bob", "What a book")]),
        { milestoneId: "tonight", noteCount: 1, unlocked: false, notes: [] },
      ])
    const screen = openActivity()
    const section = within(await screen.findByTestId("activity-reached-milestones"))
    expect(section.getByText("Finish the first book")).toBeTruthy()
    expect(section.queryByText("Tonight's chapter")).toBeNull()
    expect(section.getByTestId("milestone-view-notes")).toHaveTextContent("Read 1 note")
    expect(screen.getByTestId("milestone-notes-teaser")).toHaveTextContent(
      "1 note is waiting for you here. Finish this to read it.",
    )
  })

  it("does not treat a failed log as reached", async () => {
    withState([log("first-read", "alice", false)])
    const screen = openActivity()
    await screen.findByTestId("milestone-log-success")
    expect(screen.queryByTestId("activity-reached-milestones")).toBeNull()
  })

  it("keeps the waiting count and shows loading right after check-in until notes unlock", async () => {
    withState([])
    let resolveUnlocked!: (rows: MilestoneNotes[]) => void
    jest
      .mocked(besideApi.milestoneNotes)
      .mockResolvedValueOnce([{ milestoneId: "tonight", noteCount: 2, unlocked: false, notes: [] }])
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveUnlocked = resolve
          }),
      )
    jest.mocked(besideApi.recordLog).mockResolvedValue({ entityId: "log", duplicate: false })

    const screen = openActivity()
    expect(await screen.findByTestId("milestone-notes-teaser")).toHaveTextContent(
      "2 notes are waiting for you here. Finish this to read them.",
    )
    fireEvent.press(screen.getByTestId("milestone-log-success"))
    const view = await screen.findByTestId("milestone-view-notes")
    expect(view).toHaveTextContent("Read 2 notes")
    fireEvent.press(view)
    expect(screen.getByTestId("linked-notes-loading")).toHaveTextContent("Loading notes…")
    expect(screen.queryByTestId("linked-notes-empty")).toBeNull()

    resolveUnlocked([
      summary("tonight", [note("bob", "No spoilers before episode 3!"), note("carol", "Loved it")]),
    ])
    expect(await screen.findByText("No spoilers before episode 3!")).toBeTruthy()
    expect(screen.getByText("Loved it")).toBeTruthy()
  })
})

describe("first activity and milestone", () => {
  function openCreator() {
    const replace = jest.fn()
    const props = {
      navigation: { replace, goBack: jest.fn() },
      route: { params: { connectionId: "island" } },
    } as unknown as AppStackScreenProps<"ActivityCreate">
    jest.mocked(besideApi.state).mockResolvedValue({
      ...snapshot,
      activityTemplates: [
        {
          id: "custom-project",
          category: "custom",
          name: "Custom project",
          description: "",
          progressMode: "sum",
          unit: "steps",
          target: 5,
        },
      ],
    })
    jest.mocked(besideApi.createActivity).mockResolvedValue({ entityId: "club", duplicate: false })
    const screen = render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 375, height: 667 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <ThemeProvider>
          <ActivityCreateScreen {...props} />
        </ThemeProvider>
      </SafeAreaProvider>,
    )
    return { screen, replace }
  }

  it.each([true, false])(
    "explains the first milestone and respects whether it was requested (%s)",
    async (withMilestone) => {
      const { screen, replace } = openCreator()
      fireEvent.changeText(await screen.findByTestId("activity-name"), "Book club")
      fireEvent.press(screen.getByTestId("activity-next"))
      expect(screen.getByTestId("milestone-intro")).toHaveTextContent(/Read chapter one/)
      expect(besideApi.createActivity).not.toHaveBeenCalled()
      if (withMilestone)
        fireEvent.changeText(screen.getByTestId("milestone-name"), "Read chapter one")
      fireEvent.press(screen.getByTestId(withMilestone ? "activity-save" : "milestone-skip"))
      await waitFor(() =>
        expect(replace).toHaveBeenCalledWith("ActivityDetail", { activityId: "club" }),
      )
      expect(besideApi.createActivity).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Book club" }),
      )
      if (withMilestone)
        expect(besideApi.createMilestone).toHaveBeenCalledWith(
          expect.objectContaining({ activityId: "club", name: "Read chapter one" }),
        )
      else expect(besideApi.createMilestone).not.toHaveBeenCalled()
      screen.unmount()
      const detail = openActivity()
      expect(await detail.findByTestId("activity-plan-milestone")).toBeTruthy()
      expect(detail.queryByTestId("milestone-intro")).toBeNull()
    },
  )

  it("offers one working add action on the first existing activity, with no repeat on return", async () => {
    jest.mocked(besideApi.state).mockResolvedValue({
      ...snapshot,
      milestones: [
        { ...snapshot.milestones[0]!, policy: "open", startAt: null, endAt: null, rewardId: null },
      ],
    })
    const screen = openActivity()
    expect(await screen.findByTestId("milestone-intro")).toBeTruthy()
    expect(screen.getAllByTestId("activity-plan-milestone")).toHaveLength(1)
    fireEvent.press(screen.getByTestId("activity-plan-milestone"))
    expect(screen.getByTestId("plan-milestone-name")).toBeTruthy()
    screen.unmount()
    const next = openActivity()
    expect(await next.findByTestId("activity-plan-milestone")).toBeTruthy()
    expect(next.queryByTestId("milestone-intro")).toBeNull()
  })

  it("never offers planning to a viewer without an active participation", async () => {
    jest.mocked(besideApi.state).mockResolvedValue({ ...snapshot, participations: [] })
    const screen = openActivity()
    expect(await screen.findByTestId("activity-empty")).toBeTruthy()
    expect(screen.queryByTestId("milestone-intro")).toBeNull()
    expect(screen.queryByTestId("activity-plan-milestone")).toBeNull()
  })
})

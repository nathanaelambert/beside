import { rewardItems, type RewardItem } from "@beside/rewards"
import { fireEvent, render, within } from "@testing-library/react-native"

import { ThemeProvider } from "@/theme/context"
import type { Cadence } from "@/utils/rewardChoice"

import { RewardPicker, rewardPickerPageSize } from "./RewardPicker"

const oneOff: Cadence = { recurring: false, occurrences: 1, label: "one-off milestone" }
const weekly: Cadence = { recurring: true, occurrences: null, label: "weekly milestone" }

function renderPicker({
  items = rewardItems,
  value = null,
  cadence = oneOff,
  onChange = jest.fn(),
}: {
  items?: RewardItem[]
  value?: string | null
  cadence?: Cadence
  onChange?: jest.Mock
} = {}) {
  const props = {
    items,
    value,
    onChange,
    counts: new Map([["sunflower", 2]]),
    rosterNames: ["Alice", "Bob"],
  }
  const screen = render(
    <ThemeProvider>
      <RewardPicker {...props} cadence={cadence} />
    </ThemeProvider>,
  )
  const rerender = (next: { cadence?: Cadence; value?: string | null }) =>
    screen.rerender(
      <ThemeProvider>
        <RewardPicker {...props} value={next.value ?? value} cadence={next.cadence ?? cadence} />
      </ThemeProvider>,
    )
  return { screen, rerender, onChange }
}

const tileIds = (screen: ReturnType<typeof render>) =>
  within(screen.getByTestId("reward-grid"))
    .queryAllByRole("radio")
    .map((tile) => String(tile.props.testID).replace("reward-option-", ""))

it("opens the suggested role for the cadence and keeps the picker's test ids", () => {
  const { screen, rerender } = renderPicker()
  for (const id of ["reward-picker", "reward-suggestion", "reward-option-none"])
    expect(screen.getByTestId(id)).toBeTruthy()
  expect(screen.getByTestId("reward-role-landmark")).toBeSelected()
  // Landmarks group statues before buildings, in guide order, a page at a time.
  const landmarks = ["Statues", "Buildings"].flatMap((category) =>
    rewardItems.filter((item) => item.category === category).map((item) => item.id),
  )
  expect(tileIds(screen)).toEqual(landmarks.slice(0, rewardPickerPageSize))
  fireEvent.press(screen.getByTestId("reward-show-more"))
  expect(tileIds(screen)).toEqual(landmarks)
  expect(screen.queryByTestId("reward-option-sunflower")).toBeNull()

  rerender({ cadence: weekly })
  expect(screen.getByTestId("reward-role-collection")).toBeSelected()
  expect(screen.getByTestId("reward-option-sunflower")).toBeTruthy()
  expect(screen.queryByTestId("reward-option-owl-statue")).toBeNull()
})

it("switches roles and filters by category chips", () => {
  const { screen, onChange } = renderPicker()
  fireEvent.press(screen.getByTestId("reward-role-collection"))
  expect(screen.getByTestId("reward-role-collection")).toBeSelected()
  expect(screen.getByTestId("reward-category-all")).toBeSelected()
  expect(screen.getByTestId("reward-category-Trees")).toBeTruthy()
  expect(screen.queryByTestId("reward-category-Statues")).toBeNull()
  // Collections list trees, flowers, wilds and paths in guide order, a page at a time.
  const collection = ["Trees", "Flowers", "Wilds", "Paths"].flatMap((category) =>
    rewardItems.filter((item) => item.category === category).map((item) => item.id),
  )
  expect(tileIds(screen)).toEqual(collection.slice(0, rewardPickerPageSize))
  expect(tileIds(screen).slice(0, 3)).toEqual(["oak-tree", "pine-tree", "cherry-tree"])
  fireEvent.press(screen.getByTestId("reward-category-Flowers"))
  expect(tileIds(screen)).toEqual(
    rewardItems.filter((item) => item.category === "Flowers").map((item) => item.id),
  )
  expect(tileIds(screen).slice(0, 3)).toEqual(["sunflower", "pink-tulip", "lavender"])
  fireEvent.press(screen.getByTestId("reward-category-Wilds"))
  expect(tileIds(screen)).toContain("toadstool-ring")
  fireEvent.press(screen.getByTestId("reward-category-Flowers"))
  expect(screen.getByTestId("reward-category-fit")).toHaveTextContent(/flower bed/)
  fireEvent.press(screen.getByTestId("reward-option-sunflower"))
  expect(onChange).toHaveBeenCalledWith("sunflower")
  fireEvent.press(screen.getByTestId("reward-role-marker"))
  expect(screen.getByTestId("reward-category-all")).toBeSelected()
  // Markers list flagpoles, furniture, homestead, studio and outdoors pieces in guide order.
  const markers = ["Flagpoles", "Furniture", "Homestead", "Studio", "Outdoors"].flatMap(
    (category) => rewardItems.filter((item) => item.category === category).map((item) => item.id),
  )
  expect(tileIds(screen)).toEqual(markers.slice(0, rewardPickerPageSize))
  expect(tileIds(screen).slice(0, 3)).toEqual(["rose-pennant", "blue-banner", "weathervane"])
  fireEvent.press(screen.getByTestId("reward-category-Studio"))
  expect(tileIds(screen)).toEqual(
    rewardItems.filter((item) => item.category === "Studio").map((item) => item.id),
  )
  expect(screen.getByTestId("reward-category-fit")).toHaveTextContent(/Tools of a craft/)
  fireEvent.press(screen.getByTestId("reward-option-none"))
  expect(onChange).toHaveBeenLastCalledWith(null)
})

it("shows the pick's summary and mirror wherever the tab is", () => {
  const { screen } = renderPicker({ value: "cozy-cottage", cadence: weekly })
  expect(screen.getByTestId("reward-role-collection")).toBeSelected()
  expect(screen.getByTestId("reward-summary-name")).toHaveTextContent("Cozy cottage")
  expect(screen.getByTestId("reward-summary")).toBeTruthy()
  expect(screen.getByTestId("reward-mirror")).toBeTruthy()
})

it("renders large categories a page at a time, never hiding the current pick", () => {
  const many = Array.from({ length: 60 }, (_, i) => ({
    ...rewardItems[2]!,
    id: `flower-${i}`,
    name: `Flower ${i}`,
  }))
  const { screen } = renderPicker({ items: many, cadence: weekly, value: "flower-40" })
  const shown = tileIds(screen)
  // The first page plus everything up to the pick.
  expect(shown).toHaveLength(41)
  expect(shown.at(-1)).toBe("flower-40")
  expect(screen.getByTestId("reward-option-flower-40")).toBeSelected()
  fireEvent.press(screen.getByTestId("reward-show-more"))
  expect(tileIds(screen)).toHaveLength(Math.min(60, 41 + rewardPickerPageSize))
  expect(screen.queryByTestId("reward-show-more")).toBeNull()

  const fresh = renderPicker({ items: many, cadence: weekly }).screen
  expect(tileIds(fresh)).toHaveLength(rewardPickerPageSize)
  expect(fresh.getByTestId("reward-show-more")).toHaveTextContent(
    `Show ${rewardPickerPageSize} more`,
  )
})

import { fireEvent, render } from "@testing-library/react-native"

import { ThemeProvider } from "@/theme/context"

import { LinkedNotesModal, type LinkedNote } from "./LinkedNotesModal"
import { avatarForMember } from "./pixel-world/avatars"

function renderList(notes: LinkedNote[], loading = false) {
  const onClose = jest.fn()
  const screen = render(
    <ThemeProvider>
      <LinkedNotesModal
        visible
        milestoneName="First hike"
        notes={notes}
        loading={loading}
        onClose={onClose}
      />
    </ThemeProvider>,
  )
  return { screen, onClose }
}

it("lists each author's name and note", () => {
  const { screen } = renderList([
    {
      author: { name: "Bob", avatar: avatarForMember("Bob", 1) },
      body: "Made it to the top!",
      updatedAt: "2026-11-30T12:00:00.000Z",
    },
    {
      author: { name: "Former member" },
      body: "Bring snacks.",
      updatedAt: "2026-11-30T13:00:00.000Z",
    },
  ])
  expect(screen.getByText("Linked notes · First hike")).toBeTruthy()
  expect(screen.getAllByTestId("linked-note-row")).toHaveLength(2)
  expect(screen.getByText("Bob")).toBeTruthy()
  expect(screen.getByText("Made it to the top!")).toBeTruthy()
  expect(screen.getByText("Former member")).toBeTruthy()
  expect(screen.queryByTestId("linked-notes-empty")).toBeNull()
})

it("shows the empty state when no one else has written", () => {
  const { screen } = renderList([])
  expect(screen.getByTestId("linked-notes-list")).toHaveTextContent(
    "No one else has left a note yet.",
  )
})

it("shows a loading state while unlocked notes are still fetching", () => {
  const { screen } = renderList([], true)
  expect(screen.getByTestId("linked-notes-loading")).toHaveTextContent("Loading linked notes…")
  expect(screen.queryByTestId("linked-notes-empty")).toBeNull()
})

it("closes from the Close button and from a backdrop tap", () => {
  const { screen, onClose } = renderList([])
  fireEvent.press(screen.getByTestId("linked-notes-close"))
  fireEvent.press(screen.getByTestId("linked-notes-backdrop", { includeHiddenElements: true }))
  expect(onClose).toHaveBeenCalledTimes(2)
})

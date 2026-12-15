import { fireEvent, render } from "@testing-library/react-native"

import { ThemeProvider } from "@/theme/context"

import { LinkedNoteEditorModal } from "./LinkedNoteEditorModal"

type Props = Parameters<typeof LinkedNoteEditorModal>[0]

function renderEditor(props: Partial<Props> = {}) {
  const handlers = { onSave: jest.fn(), onCancel: jest.fn(), onDelete: jest.fn() }
  const all: Props = {
    visible: true,
    milestoneName: "First hike",
    busy: false,
    ...handlers,
    ...props,
  }
  const screen = render(
    <ThemeProvider>
      <LinkedNoteEditorModal {...all} />
    </ThemeProvider>,
  )
  const rerender = (next: Partial<Props>) =>
    screen.rerender(
      <ThemeProvider>
        <LinkedNoteEditorModal {...all} {...next} />
      </ThemeProvider>,
    )
  return { screen, rerender, ...handlers }
}

it("enables Save only for non-empty, changed text and saves the trimmed body", () => {
  const { screen, onSave } = renderEditor()
  expect(screen.getByText("Linked note · First hike")).toBeTruthy()
  expect(screen.getByTestId("linked-note-save")).toBeDisabled()
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "   ")
  expect(screen.getByTestId("linked-note-save")).toBeDisabled()
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "  What a view!  ")
  expect(screen.getByText("16 / 1000")).toBeTruthy()
  expect(screen.getByTestId("linked-note-save")).toBeEnabled()
  fireEvent.press(screen.getByTestId("linked-note-save"))
  expect(onSave).toHaveBeenCalledWith("What a view!")
  expect(screen.queryByTestId("linked-note-delete")).toBeNull()
})

it("keeps Save disabled while the note is unchanged or a save is in flight", () => {
  const { screen, rerender } = renderEditor({ initialBody: "Saved" })
  expect(screen.getByTestId("linked-note-save")).toBeDisabled()
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "Saved again")
  expect(screen.getByTestId("linked-note-save")).toBeEnabled()
  rerender({ initialBody: "Saved", busy: true })
  expect(screen.getByTestId("linked-note-save")).toBeDisabled()
  expect(screen.getByTestId("linked-note-cancel")).toBeDisabled()
})

it("keeps the draft and shows the error when a save fails", () => {
  const { screen, rerender } = renderEditor()
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "Draft")
  rerender({ busy: true })
  rerender({ busy: false, error: "Check in to this milestone before leaving a note." })
  expect(screen.getByTestId("linked-note-input").props.value).toBe("Draft")
  expect(screen.getByTestId("linked-note-error")).toHaveTextContent(
    "Check in to this milestone before leaving a note.",
  )
})

it("discards the draft on Cancel and does not close from a backdrop tap", () => {
  const { screen, rerender, onCancel } = renderEditor({ initialBody: "Saved" })
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "Unsaved edit")
  fireEvent.press(
    screen.getByTestId("linked-note-editor-backdrop", { includeHiddenElements: true }),
  )
  expect(onCancel).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId("linked-note-cancel"))
  expect(onCancel).toHaveBeenCalledTimes(1)
  rerender({ initialBody: "Saved", visible: false })
  rerender({ initialBody: "Saved", visible: true })
  expect(screen.getByTestId("linked-note-input").props.value).toBe("Saved")
})

it("asks for confirmation before deleting an existing note", () => {
  const { screen, onDelete } = renderEditor({ initialBody: "Saved" })
  fireEvent.press(screen.getByTestId("linked-note-delete"))
  expect(onDelete).not.toHaveBeenCalled()
  expect(screen.getByTestId("linked-note-delete-prompt")).toBeTruthy()
  fireEvent.press(screen.getByTestId("linked-note-delete-cancel"))
  expect(screen.queryByTestId("linked-note-delete-prompt")).toBeNull()
  fireEvent.press(screen.getByTestId("linked-note-delete"))
  fireEvent.press(screen.getByTestId("linked-note-delete-confirm"))
  expect(onDelete).toHaveBeenCalledTimes(1)
})

it("keeps an unsaved draft if initialBody updates while the modal is already open", () => {
  const { screen, rerender } = renderEditor({ initialBody: "Saved" })
  fireEvent.changeText(screen.getByTestId("linked-note-input"), "In progress")
  rerender({ initialBody: "Updated elsewhere" })
  expect(screen.getByTestId("linked-note-input").props.value).toBe("In progress")
})

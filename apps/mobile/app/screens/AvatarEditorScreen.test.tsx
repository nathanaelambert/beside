import { ApiError, avatarOptions, type AvatarAppearance } from "@beside/api-client"
import { fireEvent, render, waitFor } from "@testing-library/react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"

import { PixelArtSprite } from "@/components/BesideMark"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { besideApi } from "@/services/api/beside"
import { ThemeProvider } from "@/theme/context"

import { AvatarEditorScreen } from "./AvatarEditorScreen"

jest.mock("@/components/BesideMark", () => ({
  PixelArtSprite: jest.fn(() => null),
  useIdleFrame: () => () => "idle",
}))
jest.mock("@/components/Screen", () => ({ Screen: jest.requireActual("react-native").View }))
jest.mock("@/services/api/beside", () => ({
  besideApi: { saveHomebaseAvatar: jest.fn() },
}))

const savedAvatar: AvatarAppearance = {
  version: 1,
  skin: "bronze",
  hair: "bob",
  hairColor: "espresso",
  glasses: "round",
  outfit: "plum-cardigan",
}

function open(appearance?: AvatarAppearance) {
  const navigation = { goBack: jest.fn(), isFocused: () => true }
  const props = {
    route: {
      key: "avatar",
      name: "AvatarEditor",
      params: { connectionId: "family", homebaseName: "Family", appearance },
    },
    navigation,
  } as unknown as AppStackScreenProps<"AvatarEditor">
  return {
    ...render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <ThemeProvider>
          <AvatarEditorScreen {...props} />
        </ThemeProvider>
      </SafeAreaProvider>,
    ),
    navigation,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(besideApi.saveHomebaseAvatar).mockResolvedValue(savedAvatar)
})

it("uses saved art, previews every choice at both sizes, and saves the draft to this island", async () => {
  const screen = open(savedAvatar)
  expect(screen.getByRole("radio", { name: "Bob", checked: true })).toBeTruthy()
  for (const hair of avatarOptions.hair)
    expect(screen.getByTestId(`avatar-hair-${hair}`)).toBeTruthy()
  for (const outfit of avatarOptions.outfit)
    expect(screen.getByTestId(`avatar-outfit-${outfit}`)).toBeTruthy()
  fireEvent.press(screen.getByTestId("avatar-hair-ponytail"))
  fireEvent.press(screen.getByTestId("avatar-outfit-sage-tunic"))
  expect(screen.getByRole("radio", { name: "Ponytail", checked: true })).toBeTruthy()
  const previews = jest
    .mocked(PixelArtSprite)
    .mock.calls.slice(-2)
    .map(([props]) => props)
  expect(previews.map(({ scale }) => scale)).toEqual([3, 1])
  expect(previews[0]!.art.pixels).toHaveLength(60)
  expect(previews[0]!.art.pixels[0]).toHaveLength(48)
  expect(previews[1]!.art).toBe(previews[0]!.art)
  fireEvent.press(screen.getByTestId("avatar-save"))
  await waitFor(() => expect(screen.navigation.goBack).toHaveBeenCalledTimes(1))
  expect(besideApi.saveHomebaseAvatar).toHaveBeenCalledWith("family", {
    ...savedAvatar,
    hair: "ponytail",
    outfit: "sage-tunic",
  })
})

it("keeps the draft after a save error and starts legacy memberships with a starter avatar", async () => {
  jest.mocked(besideApi.saveHomebaseAvatar).mockRejectedValueOnce(new ApiError(404, "Missing"))
  const screen = open()
  expect(screen.getByText("Create your avatar")).toBeTruthy()
  fireEvent.press(screen.getByTestId("avatar-hair-long"))
  fireEvent.press(screen.getByTestId("avatar-save"))
  expect(await screen.findByText("This home base is no longer available.")).toBeTruthy()
  expect(screen.getByRole("radio", { name: "Long", checked: true })).toBeTruthy()
  expect(screen.navigation.goBack).not.toHaveBeenCalled()
})

// Test tools for building the island by hand: a picker for any tile in the pack, and an
// inspector for one cell (its column, what's stacked on it, lights, characters).

import { useState } from "react"
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native"
import {
  Canvas,
  FilterMode,
  Group,
  Image,
  MipmapMode,
  Rect,
  useImage,
} from "@shopify/react-native-skia"

import { Text } from "@/components/Text"
import { world, worldShape } from "@/theme/world"

import { LEVEL, PORT_TILE, type Column, type Item, type LightItem } from "./terrain"
import { TILE_INFO } from "../tiles/tileInfo"

const atlasSource = require("@assets/isometric/spritesheet.png")

const sampling = { filter: FilterMode.Nearest, mipmap: MipmapMode.None }
const COLUMNS = 11
export const TILE_COUNT = TILE_INFO.length

const KIND_NAMES = { block: "Block", water: "Water", prop: "Prop", sparkle: "Sparkle" } as const
export const tileName = (tile: number) =>
  `${KIND_NAMES[TILE_INFO[tile]?.kind ?? "block"]} ${String(tile).padStart(3, "0")}`

/** One tile from the pack, drawn crisp at a whole-number scale. */
export function TileThumb({ tile, size = 48 }: { tile: number; size?: number }) {
  const atlas = useImage(atlasSource)
  const scale = size / 32
  return (
    <Canvas style={{ width: size, height: size }} accessibilityElementsHidden>
      {atlas && (
        <Group clip={{ x: 0, y: 0, width: size, height: size }}>
          <Group
            transform={[
              { scale },
              { translateX: -(tile % COLUMNS) * 32 },
              { translateY: -Math.floor(tile / COLUMNS) * 32 },
            ]}
          >
            <Image image={atlas} x={0} y={0} width={352} height={352} sampling={sampling} />
          </Group>
        </Group>
      )}
    </Canvas>
  )
}

/** Every tile in the pack in one scrolling grid. */
export function TilePicker({ note, onPick }: { note?: string; onPick: (tile: number) => void }) {
  const atlas = useImage(atlasSource)
  const { width: screen } = useWindowDimensions()
  // Sheets have 20 pt of padding on each side.
  const across = 6
  const cell = Math.floor((screen - 40) / across)
  const rows = Math.ceil(TILE_COUNT / across)
  const scale = cell / 32
  const [picked, setPicked] = useState<number>()
  return (
    <>
      {!!note && <Text text={note} style={styles.note} />}
      <Pressable
        testID="tile-picker"
        accessibilityRole="adjustable"
        accessibilityLabel="Tiles. Tap one to place it."
        onPress={(event) => {
          const { locationX, locationY } = event.nativeEvent
          const tile = Math.floor(locationY / cell) * across + Math.floor(locationX / cell)
          if (tile < 0 || tile >= TILE_COUNT) return
          setPicked(tile)
          onPick(tile)
        }}
      >
        <Canvas style={{ width: cell * across, height: cell * rows }}>
          {atlas &&
            Array.from({ length: TILE_COUNT }, (_, tile) => {
              const x = (tile % across) * cell
              const y = Math.floor(tile / across) * cell
              return (
                <Group key={tile}>
                  <Rect
                    x={x + 1}
                    y={y + 1}
                    width={cell - 2}
                    height={cell - 2}
                    color={tile === picked ? world.meadow : world.panel}
                  />
                  <Group clip={{ x, y, width: cell, height: cell }}>
                    <Group
                      transform={[
                        { translateX: x },
                        { translateY: y },
                        { scale },
                        { translateX: -(tile % COLUMNS) * 32 },
                        { translateY: -Math.floor(tile / COLUMNS) * 32 },
                      ]}
                    >
                      <Image
                        image={atlas}
                        x={0}
                        y={0}
                        width={352}
                        height={352}
                        sampling={sampling}
                      />
                    </Group>
                  </Group>
                </Group>
              )
            })}
        </Canvas>
      </Pressable>
    </>
  )
}

function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  testID,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  testID?: string
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        testID={testID && `${testID}-down`}
        accessibilityRole="button"
        accessibilityLabel={`Lower ${label}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
        style={[styles.stepButton, value <= min && styles.disabled]}
      >
        <Text text="−" style={styles.stepText} />
      </Pressable>
      <Text text={`${label} ${value}`} style={styles.stepValue} accessibilityLiveRegion="polite" />
      <Pressable
        testID={testID && `${testID}-up`}
        accessibilityRole="button"
        accessibilityLabel={`Raise ${label}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
        style={[styles.stepButton, value >= max && styles.disabled]}
      >
        <Text text="+" style={styles.stepText} />
      </Pressable>
    </View>
  )
}

const LIGHT_COLORS = ["#ffd08a", "#9fd8ff", "#b6ff9a", "#ff9ad5", "#ffffff"]

export type CellEdit =
  | { kind: "column"; column: Column | undefined }
  | { kind: "item"; item: Item }
  | { kind: "remove-item"; id: string }
  | { kind: "pick-ground" }
  | { kind: "pick-item" }
  | { kind: "add-light" }
  | { kind: "add-character" }

/** One cell of your island: change the ground, stack things, add lights and characters. */
export function CellInspector({
  column,
  items,
  special,
  onEdit,
}: {
  column: Column | undefined
  items: Item[]
  /** The lighthouse and port can't be removed. */
  special?: "lighthouse" | "port"
  onEdit: (edit: CellEdit) => void
}) {
  return (
    <>
      <View style={styles.section}>
        <Text text="Ground" style={styles.label} />
        {column ? (
          <View style={styles.row}>
            <TileThumb tile={column.tile} />
            <View style={styles.grow}>
              <Text text={tileName(column.tile)} style={styles.value} />
              <Stepper
                testID="cell-height"
                label="Blocks"
                value={column.height}
                min={1}
                max={8}
                onChange={(height) => onEdit({ kind: "column", column: { ...column, height } })}
              />
            </View>
          </View>
        ) : (
          <Text text="Open sea." style={styles.note} />
        )}
        <View style={styles.row}>
          <Pressable
            testID="cell-change-tile"
            accessibilityRole="button"
            onPress={() => onEdit({ kind: "pick-ground" })}
            style={styles.secondarySmall}
          >
            <Text text={column ? "Change tile" : "Add ground"} style={styles.secondaryText} />
          </Pressable>
          {column && !special && (
            <Pressable
              testID="cell-remove"
              accessibilityRole="button"
              onPress={() => onEdit({ kind: "column", column: undefined })}
              style={styles.secondarySmall}
            >
              <Text text="Make it sea" style={styles.secondaryText} />
            </Pressable>
          )}
        </View>
        {special === "port" && column?.tile !== PORT_TILE && (
          <Text text="This is the port: boats still dock here." style={styles.note} />
        )}
      </View>

      <View style={styles.section}>
        <Text text={`On this cell · ${items.length}`} style={styles.label} />
        {items.map((item) => (
          <View key={item.id} style={styles.row} testID={`cell-item-${item.id}`}>
            {item.kind === "tile" ? (
              <TileThumb tile={item.tile} />
            ) : (
              <View style={[styles.swatch, { backgroundColor: item.color }]} />
            )}
            <View style={styles.grow}>
              <Text
                text={item.kind === "tile" ? tileName(item.tile) : "Light"}
                style={styles.value}
              />
              <Stepper
                testID={`item-height-${item.id}`}
                label="Height"
                value={item.z}
                min={item.kind === "light" ? 2 : -LEVEL * 2}
                max={96}
                step={item.kind === "light" ? 4 : LEVEL / 2}
                onChange={(z) => onEdit({ kind: "item", item: { ...item, z } })}
              />
              {item.kind === "light" && <LightControls light={item} onEdit={onEdit} />}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove"
              onPress={() => onEdit({ kind: "remove-item", id: item.id })}
              style={styles.remove}
            >
              <Text text="×" style={styles.stepText} />
            </Pressable>
          </View>
        ))}
        <View style={styles.wrap}>
          <Pressable
            testID="cell-add-tile"
            accessibilityRole="button"
            disabled={!column}
            onPress={() => onEdit({ kind: "pick-item" })}
            style={[styles.secondarySmall, !column && styles.disabled]}
          >
            <Text text="+ Tile" style={styles.secondaryText} />
          </Pressable>
          <Pressable
            testID="cell-add-light"
            accessibilityRole="button"
            disabled={!column}
            onPress={() => onEdit({ kind: "add-light" })}
            style={[styles.secondarySmall, !column && styles.disabled]}
          >
            <Text text="+ Light" style={styles.secondaryText} />
          </Pressable>
          <Pressable
            testID="cell-add-character"
            accessibilityRole="button"
            disabled={!column || column.height === 0}
            onPress={() => onEdit({ kind: "add-character" })}
            style={[styles.secondarySmall, (!column || column.height === 0) && styles.disabled]}
          >
            <Text text="+ Character" style={styles.secondaryText} />
          </Pressable>
        </View>
      </View>
    </>
  )
}

function LightControls({ light, onEdit }: { light: LightItem; onEdit: (edit: CellEdit) => void }) {
  return (
    <>
      <View style={styles.wrap}>
        {LIGHT_COLORS.map((color) => (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={`Light colour ${color}`}
            accessibilityState={{ selected: light.color === color }}
            onPress={() => onEdit({ kind: "item", item: { ...light, color } })}
            style={[
              styles.swatchSmall,
              { backgroundColor: color },
              light.color === color && styles.swatchSelected,
            ]}
          />
        ))}
      </View>
      <Stepper
        label="Reach"
        value={light.radius}
        min={1}
        max={14}
        onChange={(radius) => onEdit({ kind: "item", item: { ...light, radius } })}
      />
    </>
  )
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.4 },
  grow: { flex: 1, gap: 6 },
  label: { color: world.muted, fontSize: 12, lineHeight: 18 },
  note: { color: world.muted, fontSize: 12, lineHeight: 18 },
  remove: {
    alignItems: "center",
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  row: { alignItems: "center", flexDirection: "row", gap: 12 },
  secondarySmall: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14,
  },
  secondaryText: { color: world.text, fontSize: 14, lineHeight: 22 },
  section: { gap: 10 },
  stepButton: {
    alignItems: "center",
    backgroundColor: world.panel,
    borderColor: world.line,
    borderRadius: worldShape.smallRadius,
    borderWidth: worldShape.border,
    height: 36,
    justifyContent: "center",
    width: 44,
  },
  stepText: { color: world.ink, fontSize: 18, lineHeight: 22 },
  stepValue: { color: world.ink, fontSize: 14, lineHeight: 20, minWidth: 84, textAlign: "center" },
  stepper: { alignItems: "center", flexDirection: "row", gap: 8 },
  swatch: { borderColor: world.line, borderRadius: 24, borderWidth: 2, height: 48, width: 48 },
  swatchSelected: { borderColor: world.ink, borderWidth: 3 },
  swatchSmall: { borderColor: world.line, borderRadius: 14, borderWidth: 1, height: 28, width: 28 },
  value: { color: world.ink, fontSize: 15, lineHeight: 22 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
})

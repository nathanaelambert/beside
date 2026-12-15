/**
 * The pixel world's palette, lifted from PixelWorldScreen so the home base and activity
 * screens read as part of the same meadow. Use these instead of the generic app colors on
 * any screen that belongs to the shared space (home base, activities, milestones).
 */
export const world = {
  /** Page background: warm parchment. */
  paper: "#f7f3e8",
  /** Raised panels, chips and floating labels. */
  panel: "#f3f0d8",
  /** Soft green-tinted surface for thumbnails and selected rows. */
  meadow: "#e8ecd2",
  meadowBorder: "#d3dab8",
  /** Hairlines and quiet borders. */
  line: "#d8dccb",
  /** Headings and primary text. */
  ink: "#344b3d",
  /** Body text. */
  text: "#435a46",
  /** Secondary text, eyebrows and footnotes. */
  muted: "#565e49",
  /** Primary action fill and selected state. */
  forest: "#405d46",
  /** Text on forest. */
  onForest: "#f6f1df",
  /** Small accents: status dots, "open now". */
  leaf: "#6b8658",
  /** The world canvas's own backdrop, behind the Skia scene. */
  canvas: "#2b4632",
  /** Open water around the isometric island. */
  sea: "#2f5d6b",
  /** Lit shallows behind the miniature island map. */
  mapSea: "#3f7b84",
  /** Pixel-art outline color shared by avatars and sprites. */
  outline: "#3b2a2e",
  /** Warm paper top-edge highlight inside outlined cards and sheets. */
  highlight: "#fffaf0",
  /** Darker forest lip under tactile primary game buttons. */
  forestLip: "#2f4636",
  /** Warm paper edge under pinned note cards. */
  paperEdge: "#dccaa0",
  /** Terracotta clay accent for tacks and subtle badges. */
  clay: "#c8573a",
  /** Warm scrim behind bottom sheets. */
  scrim: "rgba(23, 38, 28, 0.28)",
  /** Deeper scrim behind framed pages and sign-in cards in wide browser windows. */
  pageScrim: "rgba(23, 38, 28, 0.42)",
  /** Hard pixel drop shadow tint for world-attached cards. */
  pixelShadow: "rgba(59, 42, 46, 0.26)",
  /** Errors stay warm, not alarm red. */
  error: "#a6452e",
} as const

/** Shared shapes: small radii and crisp borders matching the world's craft. */
export const worldShape = {
  radius: 8,
  smallRadius: 5,
  popupRadius: 12,
  sheetRadius: 20,
  rowRadius: 10,
  tileRadius: 8,
  border: 1,
  /** Minimum touch target height for buttons. */
  control: 48,
} as const

/** Eyebrow label style ("YOUR HOME BASE"): tiny, tracked, uppercase. */
export const worldEyebrow = {
  color: world.muted,
  fontSize: 10,
  letterSpacing: 1.7,
  lineHeight: 16,
} as const

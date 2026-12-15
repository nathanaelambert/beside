import { z } from "zod";
import { authLimits } from "./auth-limits.ts";
import { avatarAppearanceSchema } from "./avatar.ts";
import { meadowGridSize, starterOakItemId } from "./garden.ts";
import {
  EXPANSION_ZONE_IDS,
  ISLAND_MAX_X,
  ISLAND_MAX_Y,
  ISLAND_MIN_X,
  ISLAND_MIN_Y,
  MEADOW_LAYOUT_ID,
} from "./island-layout.ts";
import {
  checkMilestoneRewardChoice,
  databaseSchema,
  logInputSchema,
  milestoneInputSchema,
  milestoneRewardConflict,
} from "./validation.ts";

const id = z.string().min(1).max(200);
const name = z.string().trim().min(1).max(authLimits.nameMax);
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(authLimits.emailMax)
  .pipe(z.email())
  .meta({ format: "email", maxLength: authLimits.emailMax });
const password = z
  .string()
  .min(authLimits.passwordMin)
  .max(authLimits.passwordMax);
const inviteCode = z
  .string()
  .trim()
  .min(authLimits.inviteMin)
  .max(authLimits.inviteMax);
export const registerSchema = z.strictObject({
  name,
  email,
  password,
  inviteCode: z.string().trim().max(authLimits.inviteMax).optional(),
});
export const loginSchema = z.strictObject({ email, password });
export const joinAsGuestSchema = z.strictObject({ name, inviteCode });
export const upgradeGuestAccountSchema = z.strictObject({
  email,
  password,
  name: name.optional(),
});
export const createHomebaseSchema = z.strictObject({ name });
export const createIntroMilestoneSchema = z.strictObject({
  name: name.max(80),
});
export const plantStarterOakSchema = z.strictObject({
  x: z
    .int()
    .min(ISLAND_MIN_X)
    .max(ISLAND_MAX_X - 1)
    .multipleOf(meadowGridSize),
  y: z
    .int()
    .min(ISLAND_MIN_Y)
    .max(ISLAND_MAX_Y - 1)
    .multipleOf(meadowGridSize),
});
export const placeRewardSchema = plantStarterOakSchema.extend({
  onlyIfUnplaced: z.boolean().optional(),
});
export const rewardPlacementSchema = plantStarterOakSchema.extend({
  rewardId: id,
  itemId: id,
  placedByUserId: id.nullable(),
  placedAt: z.iso.datetime(),
  upgradeCount: z.number().int().nonnegative().optional(),
  buildReadyAt: z.iso.datetime().nullable().optional(),
});
export const expansionZoneIdSchema = z.enum(EXPANSION_ZONE_IDS);
const requirementCount = z.int().nonnegative();
export const expansionRequirementSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.enum(["starterOak", "earnedRewards", "placedRewards"]),
    required: z.int().positive(),
    current: requirementCount,
  }),
  z.strictObject({
    kind: z.literal("zoneUnlocked"),
    zoneId: expansionZoneIdSchema,
    required: z.literal(1),
    current: z.union([z.literal(0), z.literal(1)]),
  }),
]);
export const islandExpansionStatusSchema = z.enum([
  "locked",
  "eligible",
  "unlocked",
]);
export const islandExpansionSchema = z.strictObject({
  zoneId: expansionZoneIdSchema,
  status: islandExpansionStatusSchema,
  requirements: z.array(expansionRequirementSchema),
  unlockedAt: z.iso.datetime().nullable(),
  unlockedByUserId: id.nullable(),
});
// PostgreSQL bigint counters travel as decimal strings rather than JS numbers.
const liveCursorSchema = z.string().regex(/^(0|[1-9]\d{0,18})$/);
const membersVersionSchema = z.string().regex(/^[0-9a-f]{32}$/);
export const homebaseLiveQuerySchema = z.strictObject({
  membersVersion: membersVersionSchema.optional(),
  after: liveCursorSchema.optional(),
});
export const homebaseLiveSchema = z.strictObject({
  membersVersion: membersVersionSchema,
  joinCursor: liveCursorSchema,
  gardenRevision: liveCursorSchema,
  members: z
    .array(
      z.strictObject({
        id,
        name,
        avatarAppearance: avatarAppearanceSchema.optional(),
      }),
    )
    .optional()
    .describe("Public island roster; omitted when membersVersion matches."),
  joinedUserIds: z
    .array(id)
    .describe(
      "Active admissions after the supplied cursor, never on a snapshot.",
    ),
});
export const homebaseGardenSchema = z.strictObject({
  introMilestone: z
    .object({ id, activityId: id.optional(), name, completed: z.boolean() })
    .nullable()
    .optional()
    .describe(
      "The viewer's first authored board milestone on this island, and whether they have checked in.",
    ),
  introWalkCompleted: z
    .boolean()
    .optional()
    .describe(
      "Whether the viewing player has already completed the optional walk lesson.",
    ),
  firstTour: z
    .object({
      eligible: z.number().int().nonnegative(),
      started: z.boolean(),
      milestoneId: id.nullable(),
      rewardId: id.nullable(),
      visits: z.number().int().nonnegative(),
      required: z.number().int().nonnegative(),
      canVisit: z.boolean(),
      awarded: z.boolean(),
    })
    .optional(),
  layoutId: z.literal(MEADOW_LAYOUT_ID),
  expansions: z.array(islandExpansionSchema),
  oak: plantStarterOakSchema
    .extend({ itemId: z.literal(starterOakItemId) })
    .nullable(),
  rewards: z
    .array(rewardPlacementSchema)
    .describe("Earned rewards standing in the meadow, oldest first."),
  revision: liveCursorSchema
    .optional()
    .describe("Committed garden revision for this snapshot."),
  unplacedRewards: z
    .array(
      z.strictObject({
        id,
        itemId: id,
        obtainedAt: z.iso.datetime(),
      }),
    )
    .optional()
    .describe("Earned rewards waiting in this island's crate, oldest first."),
  serverTime: z.iso
    .datetime()
    .optional()
    .describe("Server time for this garden snapshot."),
});
export const rewardAgreementSchema = z.object({
  rewardId: id,
  userId: id,
  itemId: id.describe(
    "The item this person agreed to. Counts only while it matches the reward's current item.",
  ),
  agreedAt: z.iso.datetime(),
});
const hasChanges = (value: object) =>
  Object.values(value).some((field) => field !== undefined);
export const updateHomebaseSchema = createHomebaseSchema;
export const updateActivitySchema = z
  .strictObject({
    name: name.optional(),
    description: z.string().max(2000).optional(),
    target: z.number().positive().finite().optional(),
  })
  .refine(hasChanges, "Provide at least one field to update.");
// Validate schedules against the merged saved milestone in the command engine.
export const updateMilestoneSchema = z
  .strictObject({ ...milestoneInputSchema.shape })
  .omit({ activityId: true })
  .partial()
  .refine(hasChanges, "Provide at least one field to update.")
  .superRefine(checkMilestoneRewardChoice)
  .meta({ not: milestoneRewardConflict });
export const joinHomebaseSchema = z.strictObject({
  inviteCode,
});
export const inviteStatusSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("current"), homebaseId: id }),
  z.strictObject({ status: z.literal("other") }),
]);
export const homebasesQuerySchema = z.strictObject({
  inviteCode: inviteCode.optional(),
});
export const createSubjectSchema = z.strictObject({
  templateId: id,
  title: name,
  metadata: z.record(id, z.string().max(2000)).default({}),
});
export const createActivitySchema = z.strictObject({
  templateId: id,
  name,
  description: z.string().max(2000).default(""),
  connectionId: id,
  subjectIds: z.array(id).max(100).default([]),
  target: z.number().positive().finite(),
});
export const linkSubjectSchema = z.strictObject({ subjectId: id });
export const participationSchema = z.strictObject({
  target: z.number().positive().finite(),
});
export const milestoneNoteSchema = z.strictObject({
  body: z.string().trim().min(1).max(1000),
});
export const milestoneNotesSchema = z.object({
  milestoneId: id,
  noteCount: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "All notes on the milestone, including the viewer's own. Visible to every home-base member.",
    ),
  unlocked: z
    .boolean()
    .describe("Whether the viewer has reached this milestone."),
  notes: z
    .array(
      z.object({
        authorUserId: id,
        body: z.string(),
        createdAt: z.iso.datetime(),
        updatedAt: z.iso.datetime(),
      }),
    )
    .describe("Empty unless unlocked. Includes the viewer's own note."),
});
// Keep schedule refinements from the shared domain validator.
export const createMilestoneSchema = milestoneInputSchema
  .strict()
  .meta({ not: milestoneRewardConflict });
export const createLogSchema = logInputSchema
  .omit({ authorUserId: true })
  .extend({
    occurredAt: logInputSchema.shape.occurredAt
      .optional()
      .describe("Omit for an immediate check-in recorded at server time."),
  });
export const shareLogSchema = z.strictObject({
  connectionIds: z.array(id).max(100),
});
export const publicUserSchema = databaseSchema.shape.users.element.omit({
  email: true,
});
export const authUserSchema = databaseSchema.shape.users.element.extend({
  isGuest: z.boolean(),
});
export const sessionSchema = z.object({
  token: z.string(),
  expiresAt: z.iso.datetime(),
  user: authUserSchema,
});
export const mutationSchema = z.object({
  entityId: id,
  duplicate: z.boolean(),
});
export const homebaseSchema = databaseSchema.shape.connections.element.extend({
  inviteCode: z.string().nullable(),
  memberIds: z.array(id),
});
export const stateSchema = databaseSchema.extend({
  users: z.array(publicUserSchema),
  subjectTemplates: z.array(databaseSchema.shape.subjectTemplates.element),
  activityTemplates: z.array(databaseSchema.shape.activityTemplates.element),
  serverTime: z.iso
    .datetime()
    .optional()
    .describe("Server time for this state snapshot."),
});
export const errorSchema = z.object({
  statusCode: z.number(),
  message: z.string(),
  issues: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional(),
});
export type ApiState = z.infer<typeof stateSchema>;

/**
 * Capability header for `GET /state`. Clients that bundle the built-in catalog send
 * `omit`, and built-in reward items then arrive as `{ id, name, category }` without
 * their pixel grid; custom items keep theirs. Older clients receive full artifacts.
 */
export const catalogArtHeader = "x-beside-catalog-art";
export const catalogArtOmit = "omit";
/** A reward item as `GET /state` sends it: the artifact is omitted for built-ins on request. */
export type WireRewardItem = Omit<ApiState["rewardItems"][number], "artifact"> &
  Partial<Pick<ApiState["rewardItems"][number], "artifact">>;
export type WireState = Omit<ApiState, "rewardItems"> & {
  rewardItems: WireRewardItem[];
};
export type Session = z.infer<typeof sessionSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type MutationResult = z.infer<typeof mutationSchema>;
export type ApiHomebase = z.infer<typeof homebaseSchema>;
export type InviteStatus = z.infer<typeof inviteStatusSchema>;
export type HomebaseLiveQuery = z.infer<typeof homebaseLiveQuerySchema>;
export type HomebaseLive = z.infer<typeof homebaseLiveSchema>;
export type HomebaseGarden = z.infer<typeof homebaseGardenSchema>;
export type {
  ExpansionRequirement,
  ExpansionZoneId,
  IslandLayoutId,
} from "./island-layout.ts";
export type ExpansionRequirementProgress = z.infer<
  typeof expansionRequirementSchema
>;
export type IslandExpansionStatus = z.infer<typeof islandExpansionStatusSchema>;
export type IslandExpansion = z.infer<typeof islandExpansionSchema>;
export type PlantStarterOakInput = z.input<typeof plantStarterOakSchema>;
export type PlaceRewardInput = z.input<typeof placeRewardSchema>;
export type RewardPlacement = z.infer<typeof rewardPlacementSchema>;
export type RewardAgreement = z.infer<typeof rewardAgreementSchema>;
export type MilestoneNoteInput = z.input<typeof milestoneNoteSchema>;
export type MilestoneNotes = z.infer<typeof milestoneNotesSchema>;
export type RegisterInput = z.input<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
export type JoinAsGuestInput = z.input<typeof joinAsGuestSchema>;
export type UpgradeGuestAccountInput = z.input<
  typeof upgradeGuestAccountSchema
>;
export type CreateSubjectInput = z.input<typeof createSubjectSchema>;
export type CreateActivityInput = z.input<typeof createActivitySchema>;
export type CreateMilestoneInput = z.input<typeof createMilestoneSchema>;
export type UpdateActivityInput = z.input<typeof updateActivitySchema>;
export type UpdateMilestoneInput = z.input<typeof updateMilestoneSchema>;
export type CreateLogInput = z.input<typeof createLogSchema>;

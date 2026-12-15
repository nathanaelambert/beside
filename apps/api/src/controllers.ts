import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTooManyRequestsResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { Request } from "express";
import * as input from "@beside/domain/api";
import { catalogArtHeader, catalogArtOmit } from "@beside/domain/api";
import { avatarAppearanceSchema } from "@beside/domain/avatar";
import {
  AuthGuard,
  AuthService,
  GuestAccess,
  type AuthenticatedRequest,
} from "./auth.ts";
import { DatabaseService } from "./db/database.service.ts";
import { DomainService } from "./domain.service.ts";
import { GardenService } from "./garden.service.ts";
import { HomebaseLiveService } from "./homebase-live.service.ts";
import { MilestoneNotesService } from "./milestone-notes.service.ts";
import { RewardsService } from "./rewards.service.ts";
import { list, ref } from "./openapi.ts";

@ApiTags("Health")
@Controller()
export class HealthController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  @Get("health")
  @ApiOkResponse({ schema: ref("Health") })
  health() {
    return { status: "ok" };
  }
  @Get("health/ready")
  @ApiOkResponse({ schema: ref("Readiness") })
  ready() {
    return this.database.ready();
  }
}

@ApiTags("Authentication")
@Controller("api/v1/auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}
  @Post("register")
  @ApiBody({ schema: ref("Register") })
  @ApiCreatedResponse({ schema: ref("Session") })
  @ApiNotFoundResponse({
    description: "Invitation code not found; no account created",
    schema: ref("Error"),
  })
  @ApiOperation({
    summary: "Create an account and join or initialize a home base",
    description:
      "An optional inviteCode joins that existing home base. Without a code, creates an inviteable home base. Invalid codes roll back registration. Returns a 30-day bearer session. Passwords must contain 12–128 characters. No email verification or password recovery in this first pass.",
  })
  async register(@Body() body: unknown, @Req() request: Request) {
    const data = input.registerSchema.parse(body);
    await this.auth.throttle(request.ip ?? "unknown");
    return this.auth.register(data);
  }
  @Post("guest")
  @ApiOperation({
    summary: "Visit an invited home base with a 30-day guest session",
  })
  @ApiBody({ schema: ref("JoinAsGuest") })
  @ApiCreatedResponse({ schema: ref("Session") })
  @ApiNotFoundResponse({
    description: "Invite code not found",
    schema: ref("Error"),
  })
  @ApiTooManyRequestsResponse({ schema: ref("Error") })
  async joinAsGuest(@Body() body: unknown, @Req() request: Request) {
    await this.auth.throttle(request.ip ?? "unknown", "guest");
    return this.auth.joinAsGuest(input.joinAsGuestSchema.parse(body));
  }
  @Post("upgrade")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @GuestAccess()
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Save the signed-in guest account and enroll in its home base activities",
  })
  @ApiBody({ schema: ref("UpgradeGuestAccount") })
  @ApiOkResponse({ schema: ref("User") })
  @ApiConflictResponse({
    description: "Email in use or account already saved",
    schema: ref("Error"),
  })
  @ApiTooManyRequestsResponse({ schema: ref("Error") })
  async upgrade(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    await this.auth.throttle(request.ip ?? "unknown", "upgrade");
    return this.auth.upgradeGuestAccount(
      request.actor,
      input.upgradeGuestAccountSchema.parse(body),
    );
  }
  @Post("login")
  @HttpCode(200)
  @ApiBody({ schema: ref("Login") })
  @ApiOkResponse({ schema: ref("Session") })
  async login(@Body() body: unknown, @Req() request: Request) {
    const data = input.loginSchema.parse(body);
    await this.auth.throttle(request.ip ?? "unknown");
    return this.auth.login(data);
  }
  @Get("me")
  @GuestAccess()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ schema: ref("User") })
  me(@Req() request: AuthenticatedRequest) {
    return request.actor;
  }
  @Post("logout")
  @GuestAccess()
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  logout(@Req() request: AuthenticatedRequest) {
    return this.auth.logout(request.sessionHash);
  }
}

@ApiTags("Beside")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller("api/v1")
export class DomainController {
  constructor(
    @Inject(DomainService) private readonly domain: DomainService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(GardenService) private readonly garden: GardenService,
    @Inject(HomebaseLiveService) private readonly live: HomebaseLiveService,
    @Inject(RewardsService) private readonly rewardPlans: RewardsService,
    @Inject(MilestoneNotesService) private readonly milestoneNotes: MilestoneNotesService,
  ) {}
  @Get("state")
  @GuestAccess()
  @ApiOkResponse({ schema: ref("State") })
  @ApiOperation({
    summary: "Read the current user's visible model",
    description:
      "An audience-filtered projection. Profiles omit email. Guests see their island, active members, and earned rewards.",
  })
  @ApiHeader({
    name: catalogArtHeader,
    required: false,
    description: `Send "${catalogArtOmit}" to receive built-in reward items without their artifact; the client hydrates them from its bundled catalog.`,
  })
  state(@Req() request: AuthenticatedRequest) {
    return this.domain.state(request.actor.id, request.actor.isGuest, {
      omitCatalogArt: request.get(catalogArtHeader) === catalogArtOmit,
    });
  }
  @Get("homebases")
  @GuestAccess()
  @ApiQuery({
    name: "inviteCode",
    required: false,
    description: "Filter your memberships by a known invitation code",
    schema: { type: "string", minLength: 20, maxLength: 100 },
  })
  @ApiOkResponse({ schema: list("Homebase") })
  homebases(@Req() request: AuthenticatedRequest, @Query() query: unknown) {
    return this.domain.homebases(
      request.actor.id,
      input.homebasesQuerySchema.parse(query).inviteCode,
    );
  }
  @Post("homebases/invite-status")
  @HttpCode(200)
  @GuestAccess()
  @ApiOperation({
    summary: "Check an invitation without disclosing another island's details",
  })
  @ApiBody({ schema: ref("JoinHomebase") })
  @ApiOkResponse({ schema: ref("InviteStatus") })
  @ApiNotFoundResponse({
    description: "Invite code not found",
    schema: ref("Error"),
  })
  @ApiTooManyRequestsResponse({ schema: ref("Error") })
  async inviteStatus(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    await this.auth.throttle(request.ip ?? "unknown", "invite");
    return this.domain.inviteStatus(
      request.actor.id,
      input.joinHomebaseSchema.parse(body).inviteCode,
    );
  }
  @Put("homebases/:homebaseId/avatar")
  @GuestAccess()
  @ApiOperation({ summary: "Save your avatar appearance for this home base" })
  @ApiParam({ name: "homebaseId", type: String })
  @ApiBody({ schema: ref("AvatarAppearance") })
  @ApiOkResponse({ schema: ref("AvatarAppearance") })
  @ApiNotFoundResponse({
    description: "Home base membership not found",
    schema: ref("Error"),
  })
  saveAvatar(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Body() body: unknown,
  ) {
    return this.domain.saveAvatar(
      request.actor.id,
      homebaseId,
      avatarAppearanceSchema.parse(body),
    );
  }
  @Get("homebases/:homebaseId/live")
  @GuestAccess()
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({
    summary: "Read change revisions and the public roster of your island",
  })
  @ApiParam({ name: "homebaseId", type: String })
  @ApiQuery({ name: "membersVersion", required: false, type: String })
  @ApiQuery({
    name: "after",
    required: false,
    type: String,
    description: "Last joinCursor; omit for a silent snapshot.",
  })
  @ApiOkResponse({ schema: ref("HomebaseLive") })
  @ApiNotFoundResponse({
    description: "Home base membership not found",
    schema: ref("Error"),
  })
  homebaseLive(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Query() query: unknown,
  ) {
    return this.live.read(
      request.actor.id,
      homebaseId,
      input.homebaseLiveQuerySchema.parse(query),
    );
  }
  @Get("homebases/:homebaseId/garden")
  @GuestAccess()
  @ApiParam({ name: "homebaseId", type: String })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  getGarden(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
  ) {
    return this.garden.get(request.actor.id, homebaseId);
  }
  @Put("homebases/:homebaseId/garden/intro-walk")
  @GuestAccess()
  @ApiParam({ name: "homebaseId", type: String })
  @ApiBody({ schema: ref("PlantStarterOak") })
  @ApiOperation({
    summary: "Record completion of the optional welcome walk once per player",
  })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  completeIntroWalk(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") id: string,
    @Body() body: unknown,
  ) {
    return this.garden.completeIntroWalk(
      request.actor.id,
      id,
      input.plantStarterOakSchema.parse(body),
      request.actor.isGuest,
    );
  }
  @Put("homebases/:homebaseId/garden/intro-milestone")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiOperation({
    summary:
      "Create the player's first solo board milestone; retries return the same milestone.",
  })
  @ApiBody({ schema: ref("CreateIntroMilestone") })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  @ApiConflictResponse({ description: "The solo board lesson is not available." })
  createIntroMilestone(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") id: string,
    @Body() body: unknown,
  ) {
    return this.garden.createIntroMilestone(
      request.actor.id,
      id,
      input.createIntroMilestoneSchema.parse(body).name,
    );
  }
  @Put("homebases/:homebaseId/garden/first-tour")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiOperation({
    summary: "Start this island's welcome oak milestone once",
  })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  startTour(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") id: string,
  ) {
    return this.garden.startTour(request.actor.id, id);
  }
  @Post("homebases/:homebaseId/garden/starter-oak")
  @HttpCode(200)
  @ApiParam({ name: "homebaseId", type: String })
  @ApiBody({ schema: ref("PlantStarterOak") })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  @ApiOperation({
    summary:
      "Plant the shared starter oak once; retrying the same position is safe",
  })
  plantStarterOak(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Body() body: unknown,
  ) {
    return this.garden.plant(
      request.actor.id,
      homebaseId,
      input.plantStarterOakSchema.parse(body),
    );
  }
  @Post("homebases/:homebaseId/garden/expansions/:zoneId")
  @HttpCode(200)
  @ApiParam({ name: "homebaseId", type: String })
  @ApiParam({
    name: "zoneId",
    enum: [...input.expansionZoneIdSchema.options],
    enumName: "ExpansionZoneId",
  })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  @ApiBadRequestResponse({ schema: ref("Error") })
  @ApiForbiddenResponse({
    description: "A registered account is required",
    schema: ref("Error"),
  })
  @ApiNotFoundResponse({ schema: ref("Error") })
  @ApiConflictResponse({ schema: ref("Error") })
  @ApiOperation({ summary: "Clear an eligible island expansion" })
  unlockExpansion(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Param("zoneId") zoneId: string,
  ) {
    return this.garden.unlockExpansion(
      request.actor.id,
      homebaseId,
      input.expansionZoneIdSchema.parse(zoneId),
    );
  }
  @Put("homebases/:homebaseId/garden/rewards/:rewardId")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiParam({ name: "rewardId", type: String })
  @ApiBody({ schema: ref("PlaceReward") })
  @ApiOkResponse({ schema: ref("HomebaseGarden") })
  @ApiOperation({
    summary: "Place or move an earned reward in the meadow",
    description:
      "Any member can place a reward once everyone completed its milestone (409 before that), and move it later. Uses the starter oak's lawn rules; the oak and other placed rewards count as occupied. Pass onlyIfUnplaced: true for an initial build so a concurrent builder receives the first committed placement without moving it. Retrying the same position is safe.",
  })
  placeReward(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Param("rewardId") rewardId: string,
    @Body() body: unknown,
  ) {
    return this.garden.placeReward(
      request.actor.id,
      homebaseId,
      rewardId,
      input.placeRewardSchema.parse(body),
    );
  }
  @Get("homebases/:homebaseId/reward-agreements")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiOkResponse({ schema: list("RewardAgreement") })
  @ApiOperation({
    summary: "Who agreed to each reward's current item",
    description:
      "Every reward is worth the same, so the group agreeing is the only check on a choice. Picking or changing an item agrees to it automatically; agreements to an earlier item are not returned.",
  })
  rewardAgreements(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
  ) {
    return this.rewardPlans.agreements(request.actor.id, homebaseId);
  }
  @Put("rewards/:rewardId/agreement")
  @ApiParam({ name: "rewardId", type: String })
  @ApiOkResponse({ schema: list("RewardAgreement") })
  @ApiOperation({
    summary: "Agree that a reward fits its milestone",
    description:
      "Only people on the reward's roster can agree (403 otherwise). Idempotent. Returns this reward's current agreements. To disagree, change the milestone's itemId instead.",
  })
  agreeToReward(
    @Req() request: AuthenticatedRequest,
    @Param("rewardId") rewardId: string,
  ) {
    return this.rewardPlans.agree(request.actor.id, rewardId);
  }
  @Get("activities/:activityId/milestone-notes")
  @GuestAccess()
  @ApiParam({ name: "activityId", type: String })
  @ApiOkResponse({ schema: list("MilestoneNotes") })
  @ApiOperation({
    summary: "Linked notes on an activity's milestones",
    description:
      "One summary per achievement milestone that has notes or that the caller reached. Every home-base member sees the note count; only people who reached a milestone (a successful log while a member) see its notes and authors. Guests always get an empty list. Notes are not part of /state.",
  })
  @ApiNotFoundResponse({
    description: "Activity not found in the caller's home bases",
    schema: ref("Error"),
  })
  activityMilestoneNotes(
    @Req() request: AuthenticatedRequest,
    @Param("activityId") activityId: string,
  ) {
    return this.milestoneNotes.summaries(
      request.actor.id,
      activityId,
      request.actor.isGuest,
    );
  }
  @Put("milestones/:milestoneId/notes/me")
  @ApiParam({ name: "milestoneId", type: String })
  @ApiBody({ schema: ref("MilestoneNote") })
  @ApiOkResponse({ schema: ref("MilestoneNotes") })
  @ApiOperation({
    summary: "Write or replace your linked note on a milestone",
    description:
      "One note per person per milestone, up to 1000 characters. Only people who reached the milestone can write (403 otherwise), and they can keep editing after its window closes. Milestone zero can't have notes (400). Returns the milestone's notes summary.",
  })
  @ApiNotFoundResponse({
    description: "Milestone not found in the caller's home bases",
    schema: ref("Error"),
  })
  saveMilestoneNote(
    @Req() request: AuthenticatedRequest,
    @Param("milestoneId") milestoneId: string,
    @Body() body: unknown,
  ) {
    return this.milestoneNotes.saveMine(
      request.actor.id,
      milestoneId,
      input.milestoneNoteSchema.parse(body).body,
    );
  }
  @Delete("milestones/:milestoneId/notes/me")
  @ApiParam({ name: "milestoneId", type: String })
  @ApiOkResponse({ schema: ref("MilestoneNotes") })
  @ApiOperation({
    summary: "Delete your linked note on a milestone",
    description:
      "Removes only the caller's own note. Idempotent. Milestone zero can't have notes (400). Returns the milestone's notes summary, which stays locked unless the caller reached the milestone.",
  })
  @ApiNotFoundResponse({
    description: "Milestone not found in the caller's home bases",
    schema: ref("Error"),
  })
  deleteMilestoneNote(
    @Req() request: AuthenticatedRequest,
    @Param("milestoneId") milestoneId: string,
  ) {
    return this.milestoneNotes.deleteMine(request.actor.id, milestoneId);
  }
  @Post("homebases")
  @ApiBody({ schema: ref("CreateHomebase") })
  @ApiCreatedResponse({ schema: ref("Homebase") })
  createHomebase(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.createHomebase(
      request.actor.id,
      input.createHomebaseSchema.parse(body).name,
    );
  }
  @Post("homebases/join")
  @HttpCode(200)
  @ApiBody({ schema: ref("JoinHomebase") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Join a home base with its invitation code",
    description:
      "Initializes participation in existing activities. Existing reward rosters do not change. Treat the invitation code as a shared secret.",
  })
  @ApiNotFoundResponse({
    description: "Invitation code not found",
    schema: ref("Error"),
  })
  joinHomebase(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.joinHomebase(
      request.actor.id,
      input.joinHomebaseSchema.parse(body).inviteCode,
    );
  }
  @Patch("homebases/:homebaseId")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiBody({ schema: ref("UpdateHomebase") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Edit a home base",
    description:
      "Any home-base member can rename it. Membership and the invitation code are preserved.",
  })
  updateHomebase(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "updateHomebase",
      actorId: request.actor.id,
      homebaseId,
      ...input.updateHomebaseSchema.parse(body),
    });
  }
  @Delete("homebases/:homebaseId")
  @ApiParam({ name: "homebaseId", type: String })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Delete a home base",
    description:
      "Any home-base member can delete. Removes the home base, its invitation code, activities, milestone logs, progress, rewards, membership and related events for every member. Accounts and subjects are retained.",
  })
  deleteHomebase(
    @Req() request: AuthenticatedRequest,
    @Param("homebaseId") homebaseId: string,
  ) {
    return this.domain.command({
      type: "deleteHomebase",
      actorId: request.actor.id,
      homebaseId,
    });
  }
  @Patch("activities/:activityId")
  @ApiParam({ name: "activityId", type: String })
  @ApiBody({ schema: ref("UpdateActivity") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Edit an activity",
    description:
      "Any home-base member can update name and description, and their own personal target. Template and home base stay fixed.",
  })
  updateActivity(
    @Req() request: AuthenticatedRequest,
    @Param("activityId") activityId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "updateActivity",
      actorId: request.actor.id,
      activityId,
      changes: input.updateActivitySchema.parse(body),
    });
  }
  @Delete("activities/:activityId")
  @ApiParam({ name: "activityId", type: String })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Delete an activity",
    description:
      "Any home-base member can delete. Removes the activity and its milestones, milestone logs, progress, rewards and related events for every member. Subjects are retained.",
  })
  deleteActivity(
    @Req() request: AuthenticatedRequest,
    @Param("activityId") activityId: string,
  ) {
    return this.domain.command({
      type: "deleteActivity",
      actorId: request.actor.id,
      activityId,
    });
  }
  @Patch("milestones/:milestoneId")
  @ApiParam({ name: "milestoneId", type: String })
  @ApiBody({ schema: ref("UpdateMilestone") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Edit a milestone",
    description:
      "Any home-base member can update a milestone. Quantity, schedule, parent and reward choice can change before the first log; afterward only the name can change. Set itemId to null when switching to an upgradeRewardId, or clear upgradeRewardId when switching back. The upgrade snapshots all active activity participants. Milestone zero is managed automatically.",
  })
  updateMilestone(
    @Req() request: AuthenticatedRequest,
    @Param("milestoneId") milestoneId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "updateMilestone",
      actorId: request.actor.id,
      milestoneId,
      changes: input.updateMilestoneSchema.parse(body),
    });
  }
  @Delete("milestones/:milestoneId")
  @ApiParam({ name: "milestoneId", type: String })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Delete a milestone",
    description:
      "Any home-base member can delete. Removes this milestone and its descendants, their logs, progress, newly awarded rewards and related events. Earned upgrades remain on surviving rewards. Milestone zero cannot be deleted separately.",
  })
  deleteMilestone(
    @Req() request: AuthenticatedRequest,
    @Param("milestoneId") milestoneId: string,
  ) {
    return this.domain.command({
      type: "deleteMilestone",
      actorId: request.actor.id,
      milestoneId,
    });
  }
  @Get("templates")
  @ApiOkResponse({ schema: ref("Templates") })
  async templates(@Req() request: AuthenticatedRequest) {
    const db = await this.domain.state(request.actor.id);
    return {
      subjectTemplates: db.subjectTemplates,
      activityTemplates: db.activityTemplates,
    };
  }
  @Get("catalog")
  @ApiOkResponse({ schema: list("RewardItem") })
  async catalog(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).rewardItems;
  }
  @Get("subjects")
  @ApiOkResponse({ schema: list("Subject") })
  async subjects(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).subjects;
  }
  @Get("activities")
  @ApiOkResponse({ schema: list("Activity") })
  async activities(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).activities;
  }
  @Get("milestones")
  @ApiOkResponse({ schema: list("Milestone") })
  async milestones(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).milestones;
  }
  @Get("logs")
  @ApiOkResponse({ schema: list("Log") })
  async logs(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).logs;
  }
  @Get("rewards")
  @ApiOkResponse({ schema: list("Reward") })
  async rewards(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).rewards;
  }
  @Get("events")
  @ApiOkResponse({ schema: list("Event") })
  async events(@Req() request: AuthenticatedRequest) {
    return (await this.domain.state(request.actor.id)).events;
  }
  @Post("subjects")
  @ApiBody({ schema: ref("CreateSubject") })
  @ApiCreatedResponse({ schema: ref("Mutation") })
  createSubject(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.command({
      type: "createSubject",
      actorId: request.actor.id,
      ...input.createSubjectSchema.parse(body),
    });
  }
  @Post("activities")
  @ApiBody({ schema: ref("CreateActivity") })
  @ApiCreatedResponse({ schema: ref("Mutation") })
  createActivity(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.command({
      type: "createActivity",
      actorId: request.actor.id,
      ...input.createActivitySchema.parse(body),
    });
  }
  @Post("activities/:activityId/subjects")
  @ApiBody({ schema: ref("LinkSubject") })
  @ApiCreatedResponse({ schema: ref("Mutation") })
  @ApiParam({ name: "activityId", type: String })
  linkSubject(
    @Req() request: AuthenticatedRequest,
    @Param("activityId") activityId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "linkSubject",
      actorId: request.actor.id,
      activityId,
      ...input.linkSubjectSchema.parse(body),
    });
  }
  @Patch("activities/:activityId/participation")
  @ApiBody({ schema: ref("UpdateParticipation") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiParam({ name: "activityId", type: String })
  updateTarget(
    @Req() request: AuthenticatedRequest,
    @Param("activityId") activityId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "participate",
      actorId: request.actor.id,
      activityId,
      ...input.participationSchema.parse(body),
    });
  }
  @Post("milestones")
  @ApiOperation({
    summary: "Plan a milestone with an optional reward or upgrade",
    description:
      "Use itemId to plan a new item. To upgrade an earned reward in the same home base, set itemId to null and supply upgradeRewardId. All active participants at planning time must complete the milestone for the upgrade to count.",
  })
  @ApiBody({ schema: ref("CreateMilestone") })
  @ApiCreatedResponse({ schema: ref("Mutation") })
  createMilestone(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.command({
      type: "createMilestone",
      actorId: request.actor.id,
      ...input.createMilestoneSchema.parse(body),
    });
  }
  @Post("logs")
  @HttpCode(200)
  @ApiBody({ schema: ref("CreateLog") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiOperation({
    summary: "Record success or failure on one milestone",
    description:
      "The session determines the author. Omit occurredAt for an immediate check-in recorded at server time. An explicit occurredAt cannot be in the future and does not change the window rules. Reuse externalKey with the same origin to retry without duplicate credit, events, or rewards. Success must be submitted within the schedule using server time. Failure may be recorded after the window closes, but not before it opens. Outcomes after success are rejected.",
  })
  createLog(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.domain.command({
      type: "recordLog",
      actorId: request.actor.id,
      input: {
        ...input.createLogSchema.parse(body),
        authorUserId: request.actor.id,
      },
    });
  }
  @Post("logs/:logId/shares")
  @HttpCode(200)
  @ApiBody({ schema: ref("ShareLog") })
  @ApiOkResponse({ schema: ref("Mutation") })
  @ApiParam({ name: "logId", type: String })
  shareLog(
    @Req() request: AuthenticatedRequest,
    @Param("logId") logId: string,
    @Body() body: unknown,
  ) {
    return this.domain.command({
      type: "distributeLog",
      actorId: request.actor.id,
      logId,
      ...input.shareLogSchema.parse(body),
    });
  }
}

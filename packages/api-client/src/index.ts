import { consumeIslandStream } from "./island-stream.ts";
import type {
  CreateScheduleInput,
  MilestoneSchedule,
} from "@beside/domain/schedules";
export type {
  CreateScheduleInput,
  MilestoneSchedule,
} from "@beside/domain/schedules";
import type {
  ApiHomebase,
  ApiState,
  WireState,
  AuthUser,
  CreateActivityInput,
  CreateLogInput,
  CreateMilestoneInput,
  CreateSubjectInput,
  ExpansionZoneId,
  HomebaseGarden,
  HomebaseLive,
  HomebaseLiveQuery,
  InviteStatus,
  JoinAsGuestInput,
  LoginInput,
  MilestoneNoteInput,
  MilestoneNotes,
  MutationResult,
  RegisterInput,
  Session,
  PlantStarterOakInput,
  PlaceRewardInput,
  RewardAgreement,
  UpdateActivityInput,
  UpdateMilestoneInput,
  UpgradeGuestAccountInput,
} from "@beside/domain/api";
import type { AvatarAppearance } from "@beside/domain/avatar";
import { catalogArtHeader, catalogArtOmit, hydrateState } from "./catalog.ts";
export type * from "@beside/domain/api";
export { authLimits } from "@beside/domain/auth-limits";
export {
  catalogArtHeader,
  hydrateRewardItems,
  hydrateState,
  placeholderArtifact,
} from "./catalog.ts";
export type { AvatarAppearance } from "@beside/domain/avatar";
export {
  avatarOptions,
  randomStarterAvatarAppearance,
} from "@beside/domain/avatar-options";

/** A newly earned reward starts at level one. Legacy responses may omit the count. */
export const rewardLevel = (upgradeCount = 0) => upgradeCount + 1;

export class ApiError extends Error {
  readonly status: number;
  readonly issues?: { path: string; message: string }[];
  constructor(
    status: number,
    message: string,
    issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }
}
export class BesideClient {
  private token: string | null = null;
  readonly baseUrl: string;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;
  constructor(
    baseUrl: string,
    fetcher: typeof fetch = globalThis.fetch,
    timeoutMs = 15000,
  ) {
    const url = new URL(baseUrl);
    if (!/^https?:$/.test(url.protocol))
      throw new Error("The API URL must use HTTP or HTTPS.");
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.fetcher = fetcher.bind(globalThis);
    this.timeoutMs = timeoutMs;
  }
  setToken(token: string | null) {
    this.token = token;
  }
  private async request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    token = this.token,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel);
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(`${this.baseUrl}/api/v1${path}`, {
        method,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (response.status === 204) return undefined as T;
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new ApiError(
          response.status,
          data?.message ?? `API request failed (${response.status}).`,
          data?.issues,
        );
      }
      return (await response.json()) as T;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
    }
  }
  private async signIn(
    path: string,
    input: RegisterInput | LoginInput | JoinAsGuestInput,
    activateSession: boolean,
  ) {
    const session = await this.request<Session>(path, "POST", input);
    if (activateSession) this.setToken(session.token);
    return session;
  }
  register(input: RegisterInput, { activateSession = true } = {}) {
    return this.signIn("/auth/register", input, activateSession);
  }
  login(input: LoginInput, { activateSession = true } = {}) {
    return this.signIn("/auth/login", input, activateSession);
  }
  joinAsGuest(input: JoinAsGuestInput, { activateSession = true } = {}) {
    return this.signIn("/auth/guest", input, activateSession);
  }
  upgradeGuestAccount(input: UpgradeGuestAccountInput) {
    return this.request<AuthUser>("/auth/upgrade", "POST", input);
  }
  async logout() {
    const token = this.token;
    await this.request<void>("/auth/logout", "POST", undefined, token);
    if (this.token === token) this.setToken(null);
  }
  revokeSession(token: string) {
    return this.request<void>("/auth/logout", "POST", undefined, token);
  }
  me(token?: string) {
    return this.request<AuthUser>("/auth/me", "GET", undefined, token);
  }
  /**
   * The visible model. Built-in catalog art ships with this client, so the server
   * leaves it out and it is restored here by item id.
   */
  async state(): Promise<ApiState> {
    const state = await this.request<WireState>(
      "/state",
      "GET",
      undefined,
      this.token,
      {
        [catalogArtHeader]: catalogArtOmit,
      },
    );
    return hydrateState(state);
  }
  homebases(inviteCode?: string) {
    const query = inviteCode
      ? `?inviteCode=${encodeURIComponent(inviteCode)}`
      : "";
    return this.request<ApiHomebase[]>(`/homebases${query}`);
  }
  inviteStatus(inviteCode: string) {
    return this.request<InviteStatus>("/homebases/invite-status", "POST", {
      inviteCode,
    });
  }
  saveHomebaseAvatar(homebaseId: string, appearance: AvatarAppearance) {
    return this.request<AvatarAppearance>(
      `/homebases/${encodeURIComponent(homebaseId)}/avatar`,
      "PUT",
      appearance,
    );
  }
  async watchHomebase(
    homebaseId: string,
    signal: AbortSignal,
    receive: (event: HomebaseLive) => Promise<void>,
  ) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel);
    let timer: ReturnType<typeof setTimeout>;
    const touch = () => {
      clearTimeout(timer);
      timer = setTimeout(cancel, 65_000);
    };
    touch();
    try {
      const response = await this.fetcher(
        this.baseUrl +
          "/api/v1/homebases/" +
          encodeURIComponent(homebaseId) +
          "/events",
        {
          signal: controller.signal,
          headers: {
            Accept: "text/event-stream",
            ...(this.token ? { Authorization: "Bearer " + this.token } : {}),
          },
        },
      );
      if (!response.ok)
        throw new ApiError(response.status, "Cannot open island stream.");
      if (
        !response.body ||
        !response.headers.get("content-type")?.startsWith("text/event-stream")
      )
        throw new Error("Missing island event stream.");
      await consumeIslandStream(response.body, receive, touch);
    } finally {
      clearTimeout(timer!);
      controller.abort();
      signal.removeEventListener("abort", cancel);
    }
  }
  homebaseLive(
    homebaseId: string,
    query: HomebaseLiveQuery = {},
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (query.membersVersion)
      params.set("membersVersion", query.membersVersion);
    if (query.after) params.set("after", query.after);
    const suffix = params.toString();
    return this.request<HomebaseLive>(
      `/homebases/${encodeURIComponent(homebaseId)}/live${suffix ? `?${suffix}` : ""}`,
      "GET",
      undefined,
      this.token,
      {},
      signal,
    );
  }
  homebaseGarden(homebaseId: string, signal?: AbortSignal) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden`,
      "GET",
      undefined,
      this.token,
      {},
      signal,
    );
  }
  startFirstTour(homebaseId: string) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/first-tour`,
      "PUT",
    );
  }
  completeIntroWalk(homebaseId: string, destination: PlantStarterOakInput) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/intro-walk`,
      "PUT",
      destination,
    );
  }
  createIntroMilestone(homebaseId: string, name: string) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/intro-milestone`,
      "PUT",
      { name },
    );
  }
  plantStarterOak(homebaseId: string, position: PlantStarterOakInput) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/starter-oak`,
      "POST",
      position,
    );
  }
  unlockHomebaseExpansion(
    homebaseId: string,
    zoneId: ExpansionZoneId,
  ): Promise<HomebaseGarden> {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/expansions/${encodeURIComponent(zoneId)}`,
      "POST",
    );
  }
  /** Place or move an earned reward in the home base's meadow. */
  placeReward(
    homebaseId: string,
    rewardId: string,
    position: PlaceRewardInput,
  ) {
    return this.request<HomebaseGarden>(
      `/homebases/${encodeURIComponent(homebaseId)}/garden/rewards/${encodeURIComponent(rewardId)}`,
      "PUT",
      position,
    );
  }
  rewardAgreements(homebaseId: string) {
    return this.request<RewardAgreement[]>(
      `/homebases/${encodeURIComponent(homebaseId)}/reward-agreements`,
    );
  }
  agreeToReward(rewardId: string) {
    return this.request<RewardAgreement[]>(
      `/rewards/${encodeURIComponent(rewardId)}/agreement`,
      "PUT",
    );
  }
  milestoneNotes(activityId: string) {
    return this.request<MilestoneNotes[]>(
      `/activities/${encodeURIComponent(activityId)}/milestone-notes`,
    );
  }
  saveMilestoneNote(milestoneId: string, note: MilestoneNoteInput) {
    return this.request<MilestoneNotes>(
      `/milestones/${encodeURIComponent(milestoneId)}/notes/me`,
      "PUT",
      note,
    );
  }
  deleteMilestoneNote(milestoneId: string) {
    return this.request<MilestoneNotes>(
      `/milestones/${encodeURIComponent(milestoneId)}/notes/me`,
      "DELETE",
    );
  }
  createHomebase(name: string) {
    return this.request<ApiHomebase>("/homebases", "POST", { name });
  }
  joinHomebase(inviteCode: string) {
    return this.request<MutationResult>("/homebases/join", "POST", {
      inviteCode,
    });
  }
  updateHomebase(homebaseId: string, name: string) {
    return this.request<MutationResult>(
      `/homebases/${encodeURIComponent(homebaseId)}`,
      "PATCH",
      { name },
    );
  }
  deleteHomebase(homebaseId: string) {
    return this.request<MutationResult>(
      `/homebases/${encodeURIComponent(homebaseId)}`,
      "DELETE",
    );
  }
  updateActivity(activityId: string, input: UpdateActivityInput) {
    return this.request<MutationResult>(
      `/activities/${encodeURIComponent(activityId)}`,
      "PATCH",
      input,
    );
  }
  deleteActivity(activityId: string) {
    return this.request<MutationResult>(
      `/activities/${encodeURIComponent(activityId)}`,
      "DELETE",
    );
  }
  updateMilestone(milestoneId: string, input: UpdateMilestoneInput) {
    return this.request<MutationResult>(
      `/milestones/${encodeURIComponent(milestoneId)}`,
      "PATCH",
      input,
    );
  }
  deleteMilestone(milestoneId: string) {
    return this.request<MutationResult>(
      `/milestones/${encodeURIComponent(milestoneId)}`,
      "DELETE",
    );
  }
  createSubject(input: CreateSubjectInput) {
    return this.request<MutationResult>("/subjects", "POST", input);
  }
  createActivity(input: CreateActivityInput) {
    return this.request<MutationResult>("/activities", "POST", input);
  }
  linkSubject(activityId: string, subjectId: string) {
    return this.request<MutationResult>(
      `/activities/${encodeURIComponent(activityId)}/subjects`,
      "POST",
      { subjectId },
    );
  }
  updateTarget(activityId: string, target: number) {
    return this.request<MutationResult>(
      `/activities/${encodeURIComponent(activityId)}/participation`,
      "PATCH",
      { target },
    );
  }
  createMilestone(input: CreateMilestoneInput) {
    return this.request<MutationResult>("/milestones", "POST", input);
  }
  schedules(activityId: string) {
    return this.request<MilestoneSchedule[]>(
      `/activities/${encodeURIComponent(activityId)}/schedules`,
    );
  }
  createSchedule(activityId: string, input: CreateScheduleInput) {
    return this.request<MilestoneSchedule>(
      `/activities/${encodeURIComponent(activityId)}/schedules`,
      "POST",
      input,
    );
  }
  deleteSchedule(scheduleId: string) {
    return this.request<MutationResult>(
      `/schedules/${encodeURIComponent(scheduleId)}`,
      "DELETE",
    );
  }
  recordLog(input: CreateLogInput) {
    return this.request<MutationResult>("/logs", "POST", input);
  }
  shareLog(logId: string, connectionIds: string[]) {
    return this.request<MutationResult>(
      `/logs/${encodeURIComponent(logId)}/shares`,
      "POST",
      { connectionIds },
    );
  }
}

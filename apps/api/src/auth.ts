import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { PoolClient } from "pg";
import type { User } from "@beside/domain/types";
import type {
  AuthUser,
  JoinAsGuestInput,
  LoginInput,
  RegisterInput,
  Session,
  UpgradeGuestAccountInput,
} from "@beside/domain/api";
import { randomStarterAvatarAppearance } from "@beside/domain/avatar-options";
import { id } from "@beside/domain/model";
import { DatabaseService } from "./db/database.service.ts";
import {
  createHomebase,
  enrollHomebaseMemberInActivities,
  joinHomebase,
} from "./homebases.ts";

const derive = promisify(scrypt);
export const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export type AuthenticatedRequest = Request & {
  actor: AuthUser;
  sessionHash: string;
};
const guestAccess = Symbol("guestAccess");
export const GuestAccess = () => SetMetadata(guestAccess, true);

const authUser = (user: User): AuthUser => ({
  ...user,
  isGuest: user.email === null,
});

async function ensureEmailAvailable(client: PoolClient, email: string) {
  const result = await client.query("SELECT 1 FROM app_user WHERE email = $1", [
    email,
  ]);
  if (result.rowCount)
    throw new ConflictException("An account with this email already exists.");
}

async function saveCredential(
  client: PoolClient,
  userId: string,
  passwordHash: string,
) {
  await client.query(
    "INSERT INTO auth_credential(user_id, password_hash) VALUES ($1, $2)",
    [userId, passwordHash],
  );
}
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await derive(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
async function checkPassword(password: string, hash: string) {
  const [salt, encoded] = hash.split(":");
  const expected = Buffer.from(encoded!, "hex");
  const actual = (await derive(password, salt!, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  async throttle(
    ip: string,
    purpose: "credentials" | "guest" | "upgrade" | "invite" = "credentials",
  ) {
    const key = tokenHash(
      purpose === "credentials" ? `auth:${ip}` : `auth:${purpose}:${ip}`,
    );
    const pool = this.database.getPool();
    await pool.query("DELETE FROM auth_rate_limit WHERE reset_at < now()");
    const result = await pool.query(
      "INSERT INTO auth_rate_limit(key, count, reset_at) VALUES ($1, 1, now() + interval '15 minutes') ON CONFLICT (key) DO UPDATE SET count = auth_rate_limit.count + 1 RETURNING count",
      [key],
    );
    if (result.rows[0].count > 30)
      throw new HttpException(
        purpose === "invite"
          ? "Too many invitation checks. Try again in 15 minutes."
          : "Too many sign-in attempts. Try again in 15 minutes.",
        429,
      );
  }
  private async session(client: PoolClient, user: User): Promise<Session> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    ).toISOString();
    await client.query("DELETE FROM auth_session WHERE expires_at <= now()");
    await client.query(
      "INSERT INTO auth_session(token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
      [tokenHash(token), user.id, expiresAt],
    );
    return { token, expiresAt, user: authUser(user) };
  }
  async register(input: RegisterInput) {
    const passwordHash = await hashPassword(input.password);
    return this.database.transaction(true, async (client) => {
      await ensureEmailAvailable(client, input.email);
      const user: User = {
        id: id("user"),
        name: input.name,
        email: input.email,
        color: "blue",
      };
      await client.query(
        "INSERT INTO app_user(id, name, email, color) VALUES ($1, $2, $3, $4)",
        [user.id, user.name, user.email, user.color],
      );
      await saveCredential(client, user.id, passwordHash);
      const inviteCode = input.inviteCode?.trim();
      if (inviteCode) {
        await joinHomebase(client, user.id, inviteCode, {
          avatarAppearance: randomStarterAvatarAppearance(),
        });
      } else await createHomebase(client, user.id, `${user.name}'s home base`);
      return this.session(client, user);
    });
  }
  async joinAsGuest(input: JoinAsGuestInput) {
    return this.database.transaction(true, async (client) => {
      const user: User = {
        id: id("user"),
        name: input.name,
        email: null,
        color: "blue",
      };
      await client.query(
        "INSERT INTO app_user(id, name, email, color) VALUES ($1, $2, NULL, $3)",
        [user.id, user.name, user.color],
      );
      await joinHomebase(client, user.id, input.inviteCode, {
        avatarAppearance: randomStarterAvatarAppearance(),
        enrollInActivities: false,
      });
      return this.session(client, user);
    });
  }
  async upgradeGuestAccount(actor: AuthUser, input: UpgradeGuestAccountInput) {
    if (!actor.isGuest)
      throw new ConflictException("This account is already saved.");
    const passwordHash = await hashPassword(input.password);
    return this.database.transaction(true, async (client) => {
      await ensureEmailAvailable(client, input.email);
      const { rows } = await client.query<User>(
        `UPDATE app_user SET email = $2, name = COALESCE($3, name)
         WHERE id = $1 AND email IS NULL RETURNING id, name, email, color`,
        [actor.id, input.email, input.name],
      );
      const user = rows[0];
      if (!user) throw new ConflictException("This account is already saved.");
      await saveCredential(client, user.id, passwordHash);
      await enrollHomebaseMemberInActivities(client, user.id);
      return authUser(user);
    });
  }
  async login(input: LoginInput) {
    const result = await this.database
      .getPool()
      .query<User & { password_hash: string }>(
        "SELECT u.id, u.name, u.email, u.color, c.password_hash FROM app_user u JOIN auth_credential c ON c.user_id = u.id WHERE u.email = $1",
        [input.email],
      );
    const row = result.rows[0];
    // Still derive a key for unknown emails, so timing doesn't trivially expose accounts.
    const valid = await checkPassword(
      input.password,
      row?.password_hash ?? `${"0".repeat(32)}:${"0".repeat(128)}`,
    );
    if (!row || !valid)
      throw new UnauthorizedException("Email or password is incorrect.");
    return this.database.transaction(true, (client) =>
      this.session(client, {
        id: row.id,
        name: row.name,
        email: row.email,
        color: row.color,
      }),
    );
  }
  async authenticate(token: string) {
    const hash = tokenHash(token);
    const result = await this.database
      .getPool()
      .query<User>(
        "SELECT u.id, u.name, u.email, u.color FROM auth_session s JOIN app_user u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()",
        [hash],
      );
    if (!result.rows[0])
      throw new UnauthorizedException(
        "Session is invalid or expired. Sign in again.",
      );
    return { user: authUser(result.rows[0]), hash };
  }
  async logout(hash: string) {
    await this.database
      .getPool()
      .query("DELETE FROM auth_session WHERE token_hash = $1", [hash]);
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(
      request.headers.authorization ?? "",
    );
    if (!match)
      throw new UnauthorizedException("A bearer session token is required.");
    const { user, hash } = await this.auth.authenticate(match[1]!);
    if (
      user.isGuest &&
      !this.reflector.get<boolean>(guestAccess, context.getHandler())
    )
      throw new ForbiddenException("Save your account to use this feature.");
    request.actor = user;
    request.sessionHash = hash;
    return true;
  }
}

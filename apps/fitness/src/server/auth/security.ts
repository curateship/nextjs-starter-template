import { createHash, randomBytes, randomUUID } from "node:crypto"

import {
  getCookie,
  getRequestHeader,
  getRequestIP,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server"
import { hash, verify } from "argon2"
import { eq, and, count, desc, gt, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm"

import appPackage from "../../../package.json"

import { normalizeSessionPolicy } from "@/lib/custom-shell"
import {
  DEFAULT_AUTH_LINK_EXPIRY,
  authTokenTtlMs,
  type AuthLinkExpiry,
  type AuthTokenPurpose,
} from "@/lib/email/auth-token-expiry"
import { db, type CustomShellDb } from "@/server/db"
import {
  customShellAuthTokens,
  customShellSessions,
  customShellSettings,
  customShellUsers,
  DEFAULT_SETTINGS_KEY,
  type CustomShellUser,
} from "@/server/schema"

/**
 * Derived from the app's name in package.json, the same way `app-port.ts`
 * finds the dev port — so a copied app that renames its package gets its own
 * cookie with no further edits. That matters on localhost, where cookies are
 * scoped by host, not port: two apps sharing this name would sign each other
 * out. For the shell itself this still resolves to "custom_shell_session".
 */
export const SESSION_COOKIE_NAME = `${appPackage.name
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "_")
  .replace(/^_+|_+$/g, "")}_session`
const TEN_YEARS_IN_HOURS = 24 * 365 * 10
const SESSION_TTL_HOURS = Number.parseInt(
  process.env.CUSTOM_SHELL_SESSION_TTL_HOURS || String(TEN_YEARS_IN_HOURS),
  10
)

export function now() {
  return new Date()
}

export function uuid() {
  return randomUUID()
}

/** Private: sessions are only ever started through `createUserSession`. */
function createSessionToken() {
  return randomUUID() + randomUUID()
}

/** Single-use secret for verification and password-reset links. */
export function createSecretToken() {
  return randomBytes(32).toString("hex")
}

export function hashToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex")
}

export function hashSessionToken(token: string) {
  return hashToken(token)
}

export function createSessionExpiresAt() {
  return new Date(now().getTime() + SESSION_TTL_HOURS * 60 * 60 * 1000)
}

// Matches the parameters of the seeded admin hash in scripts/setup-database.mjs
// so both are verifiable by the same argon2 settings.
export function hashPassword(password: string) {
  return hash(password, {
    type: 2,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  })
}

/**
 * A null hash is an account with no password — one created by signing in with
 * Google. Nothing typed can match it, and answering that here means no caller
 * has to remember the case.
 */
export async function verifyPassword(
  passwordHash: string | null,
  password: string
) {
  if (!passwordHash) {
    return false
  }

  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

type AuthTokenDatabase = Pick<CustomShellDb, "insert" | "update">

/**
 * Issues a link token and returns the raw secret; only its hash is stored.
 *
 * `newEmail` is for a `change_email` link alone — the address opening it would
 * move the account to. The table's own check constraint holds the pairing both
 * ways, so a change link cannot be written without one and no other kind can
 * carry one.
 */
export async function createAuthToken(
  userId: string,
  purpose: AuthTokenPurpose,
  database: AuthTokenDatabase = db,
  options: {
    newEmail?: string | null
    expiry?: AuthLinkExpiry
  } = {}
) {
  const token = createSecretToken()
  const createdAt = now()

  await database.insert(customShellAuthTokens).values({
    id: uuid(),
    userId,
    tokenHash: hashToken(token),
    purpose,
    newEmail: options.newEmail ?? null,
    expiresAt: new Date(
      createdAt.getTime() +
        authTokenTtlMs(purpose, options.expiry ?? DEFAULT_AUTH_LINK_EXPIRY)
    ),
    createdAt,
  })

  return token
}

/**
 * Spends a link token. The update is the guard: a token that is expired or
 * already used matches nothing, so it can never be redeemed twice.
 */
export async function consumeAuthToken(
  token: string,
  purpose: AuthTokenPurpose,
  database: AuthTokenDatabase = db,
  timestamp = now()
) {
  const [consumed] = await database
    .update(customShellAuthTokens)
    .set({ usedAt: timestamp })
    .where(
      and(
        eq(customShellAuthTokens.tokenHash, hashToken(token)),
        eq(customShellAuthTokens.purpose, purpose),
        isNull(customShellAuthTokens.usedAt),
        gt(customShellAuthTokens.expiresAt, timestamp)
      )
    )
    .returning()

  if (!consumed) {
    throw new Error("INVALID_OR_EXPIRED_TOKEN")
  }

  return consumed
}

// Session cookie: SameSite=Lax, and only Secure over real HTTPS. The IDE's
// embedded preview is not a secure context, so a Secure cookie would be rejected
// and sign-in would silently fail — keep it non-Secure in http dev. Route auth
// is guarded by the _authenticated loader (reads the cookie from the request),
// and CSRF by requireAppOrigin() on every mutation.
export function setSessionCookie(token: string) {
  setCookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    maxAge: SESSION_TTL_HOURS * 3600,
    path: "/",
    sameSite: "lax",
    secure: getRequestProtocol({ xForwardedProto: true }) === "https",
  })
}

export function clearSessionCookie() {
  setCookie(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    maxAge: 0,
    path: "/",
    sameSite: "lax",
    secure: getRequestProtocol({ xForwardedProto: true }) === "https",
  })
}

/**
 * Who the app should treat this browser as, and — while an admin is viewing the
 * app as a member — who is really behind it.
 */
export type SessionContext = {
  /** The person every query and guard should act as. */
  user: CustomShellUser
  /** The admin looking through their eyes, or null in the normal case. */
  viewedBy: CustomShellUser | null
}

export async function findSessionContext(
  database: CustomShellDb = db
): Promise<SessionContext | null> {
  const token = getCookie(SESSION_COOKIE_NAME)
  return token ? findSessionContextByToken(token, database) : null
}

export async function findCurrentUser(database: CustomShellDb = db) {
  return (await findSessionContext(database))?.user ?? null
}

/**
 * Whether the app may treat an account as usable right now.
 *
 * Suspended and closing accounts cannot hold a session or use an account link.
 * Keeping that status check in one place stops those two entry paths drifting.
 */
export function isActiveAccount<User extends Pick<CustomShellUser, "status">>(
  user: User | null | undefined
): user is User {
  return user?.status === "active"
}

/**
 * The account for an email address on one site. The one lookup for every
 * path that starts from a typed-in email — signing up, signing in, asking for
 * a reset link, asking for a sign-in link, Google — so none of them can
 * disagree about whose account an address belongs to.
 *
 * **An account belongs to the site it was made on** (Tyler, 13 Dec 2026). So
 * this finds the address's account on `siteId`, the site the request is on,
 * or an account with no site, which is an admin's and is found on every site.
 * The same address on another site is a different person's account and is
 * never found here. When both exist the admin's wins, so an admin can always
 * get in. `siteId` is null only on a deployment with no site yet, where every
 * account has none.
 *
 * The address must already be lowercased; every caller gets that from the
 * form's own `emailSchema`. The comparison lowercases the stored side only, so
 * a capital letter left in the argument matches nothing at all.
 */
export async function findUserByEmail(
  email: string,
  siteId: string | null,
  database: CustomShellDb = db
) {
  const [user] = await database
    .select()
    .from(customShellUsers)
    .where(
      and(
        sql`lower(${customShellUsers.email}) = ${email}`,
        accountOnSite(siteId)
      )
    )
    .orderBy(sql`${customShellUsers.siteId} is null desc`)
    .limit(1)

  return user ?? null
}

/**
 * Whether an address is free for this account to move to. A member's address
 * needs to be free on its own site and among admins. An admin's needs to be
 * free everywhere, because an admin's account is found on every site and
 * would hide a member's account on the same address.
 */
export async function emailTakenFor(
  account: Pick<CustomShellUser, "id" | "siteId">,
  email: string,
  database: CustomShellDb = db
): Promise<boolean> {
  const [row] = await database
    .select({ id: customShellUsers.id })
    .from(customShellUsers)
    .where(
      and(
        sql`lower(${customShellUsers.email}) = ${email}`,
        ne(customShellUsers.id, account.id),
        account.siteId === null ? undefined : accountOnSite(account.siteId)
      )
    )
    .limit(1)
  return Boolean(row)
}

/** Accounts that sign in on this site: its own members and every admin. */
export function accountOnSite(siteId: string | null): SQL {
  const noSite = isNull(customShellUsers.siteId)
  return (siteId ? or(eq(customShellUsers.siteId, siteId), noSite) : noSite) as SQL
}

/**
 * Whether this account may sign in on this site, for the paths that start
 * from something other than an email: a link from an email, a Google id, a
 * passkey. A link copied from one site's email to another site's address
 * finds an account that is not that site's, and signs nobody in.
 */
export function accountSignsInOn(
  user: Pick<CustomShellUser, "siteId">,
  siteId: string | null
): boolean {
  return user.siteId === null || user.siteId === siteId
}

/** The one signed-in check. Server functions and loaders both go through it. */
export async function requireUser(database: CustomShellDb = db) {
  const user = await findCurrentUser(database)
  if (!user) {
    throw new Error("AUTH_REQUIRED")
  }
  return user
}

/**
 * The account that actually owns this browser's session — which, while an admin
 * is viewing the app as a member, is the admin and not the member.
 *
 * Anything that manages the sessions themselves has to go through this rather
 * than `requireUser`. Acting as the viewed member would show an admin somebody
 * else's browsers and addresses, and let them sign that person out of their own
 * account.
 */
export async function requireSessionOwner(database: CustomShellDb = db) {
  const context = await findSessionContext(database)
  if (!context) {
    throw new Error("AUTH_REQUIRED")
  }
  return context.viewedBy ?? context.user
}

/**
 * The signed-in account, and only when the browser really is that person.
 *
 * `requireUser` answers with the member an admin is *looking at the app as*,
 * which is right for reading their screen and wrong for changing how their
 * account is signed in to. This refuses instead, so an admin has to leave the
 * view — and be themselves — before credentials on either account can change.
 */
export async function requireOwnAccount(database: CustomShellDb = db) {
  const context = await findSessionContext(database)
  if (!context) {
    throw new Error("AUTH_REQUIRED")
  }
  if (context.viewedBy) {
    throw new Error("VIEW_AS_ACTIVE")
  }
  return context.user
}

export async function requireAdmin(database: CustomShellDb = db) {
  const user = await requireUser(database)
  if (!isAdmin(user)) {
    throw new Error("FORBIDDEN")
  }
  return user
}

export function isAdmin(user: Pick<CustomShellUser, "role">) {
  return user.role === "admin"
}

/**
 * What to remember about the browser a session was started from. Null rather
 * than a stand-in when either is missing, so the Security tab can say it does
 * not know instead of showing everyone the same made-up value.
 */
export type SessionOrigin = {
  userAgent: string | null
  ipAddress: string | null
}

/**
 * Reads this request's browser and address for the session about to be started.
 * Every way in uses it, so one sign-in is described exactly like another.
 *
 * The user agent is capped because it is a header the caller writes: a huge one
 * would otherwise be stored whole, once per sign-in. 512 characters is roughly
 * double the longest real browser sends.
 */
export function describeRequestOrigin(): SessionOrigin {
  return {
    userAgent: getRequestHeader("user-agent")?.slice(0, 512) ?? null,
    ipAddress: getRequestIP({ xForwardedFor: true }) ?? null,
  }
}

/**
 * Starts a signed-in session for an account and hands back its raw token. The
 * caller puts that token in the cookie; only its hash is ever stored.
 *
 * Every way into the app goes through here — the password form and the sign-in
 * link both — so a session started by one is indistinguishable from a session
 * started by the other, right down to the tidy-up below.
 *
 * That tidy-up first: this account's dead sessions are cleared before another is
 * added. Nothing sweeps them up otherwise, since a session only disappears when
 * somebody signs out or when its own browser comes back and is turned away.
 * Left alone the Security tab fills with browsers that nobody could get in with.
 */
export async function createUserSession(
  userId: string,
  origin: SessionOrigin,
  database: CustomShellDb = db
) {
  await pruneRefusedSessions(userId, database)

  const token = createSessionToken()
  const createdAt = now()

  await database.insert(customShellSessions).values({
    id: uuid(),
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt: createSessionExpiresAt(),
    createdAt,
    lastSeenAt: createdAt,
    // Recorded once, at sign-in, and never touched again. This is what the
    // Security tab shows so somebody can tell their own browsers apart.
    ...origin,
  })

  return token
}

/**
 * Signs out every other device by dropping their sessions.
 *
 * Takes only what it uses, so a caller inside a transaction can hand it the
 * transaction — stopping an email change signs the account out as part of the
 * same all-or-nothing write that cancels the change.
 */
export async function deleteOtherSessions(
  userId: string,
  currentToken: string | undefined,
  database: Pick<CustomShellDb, "delete"> = db
) {
  const deleted = await database
    .delete(customShellSessions)
    .where(
      currentToken
        ? and(
            eq(customShellSessions.userId, userId),
            ne(customShellSessions.tokenHash, hashToken(currentToken))
          )
        : eq(customShellSessions.userId, userId)
    )
    .returning({ id: customShellSessions.id })

  return deleted.length
}

export function getSessionToken() {
  return getCookie(SESSION_COOKIE_NAME)
}

/** One signed-in browser, as the Security tab shows it. */
export type UserSession = {
  id: string
  /** How the browser introduced itself, or null if it did not. */
  userAgent: string | null
  ipAddress: string | null
  createdAt: Date
  lastSeenAt: Date
  /** The browser asking for the list. It is never offered a sign-out button. */
  isCurrent: boolean
}

/**
 * How many devices the list shows.
 *
 * There is a cap because sessions last a long time and nothing prunes them: an
 * account two weeks into daily use can easily hold hundreds, and all of them in
 * one modal is a wall nobody can read. The count of the rest is returned so the
 * page can say plainly that there are more, and "sign out all other devices"
 * clears them in one go.
 */
export const SESSION_LIST_LIMIT = 20

/**
 * The rule for "this session would still let somebody in", written the same way
 * `findSessionContextByToken` above decides it: inside its own lifetime, and
 * inside both limits from the Sessions card on General settings. A limit of 0
 * means it is off.
 *
 * The Security tab must not list a session the app would already refuse. Left
 * to the lifetime alone it would show sessions that die the moment their
 * browser tries to use them, which is worse than not listing them at all.
 */
function stillSignedIn(
  userId: string,
  policy: { maxAgeDays: number; idleMinutes: number },
  timestamp: Date
) {
  const conditions = [
    eq(customShellSessions.userId, userId),
    gt(customShellSessions.expiresAt, timestamp),
  ]

  if (policy.maxAgeDays > 0) {
    conditions.push(
      gt(
        customShellSessions.createdAt,
        new Date(timestamp.getTime() - policy.maxAgeDays * DAY_MS)
      )
    )
  }
  if (policy.idleMinutes > 0) {
    conditions.push(
      gt(
        customShellSessions.lastSeenAt,
        new Date(timestamp.getTime() - policy.idleMinutes * MINUTE_MS)
      )
    )
  }

  return and(...conditions)
}

/**
 * The opposite of `stillSignedIn` above: the session is out of its own lifetime,
 * or past one of the two limits from the Sessions card on General settings.
 * Written once because
 * both the sign-in tidy-up and the app-wide cleanup delete on exactly this rule,
 * and two copies of it could drift apart into two different answers.
 */
function refusedSessions(
  policy: { maxAgeDays: number; idleMinutes: number },
  timestamp: Date
) {
  const refused = [lte(customShellSessions.expiresAt, timestamp)]

  if (policy.maxAgeDays > 0) {
    refused.push(
      lte(
        customShellSessions.createdAt,
        new Date(timestamp.getTime() - policy.maxAgeDays * DAY_MS)
      )
    )
  }
  if (policy.idleMinutes > 0) {
    refused.push(
      lte(
        customShellSessions.lastSeenAt,
        new Date(timestamp.getTime() - policy.idleMinutes * MINUTE_MS)
      )
    )
  }

  return or(...refused)
}

/**
 * Deletes the sessions this account has that would already be refused, and
 * answers how many went.
 *
 * Called at sign-in, so the pile clears itself without a background job. It is
 * only ever the signer's own rows, and only ones the very next request would
 * have deleted anyway — this brings the deletion forward, it does not sign
 * anybody out who was still getting in.
 */
export async function pruneRefusedSessions(
  userId: string,
  database: CustomShellDb = db
) {
  const policy = await readSessionPolicyRow(database)

  const deleted = await database
    .delete(customShellSessions)
    .where(
      and(
        eq(customShellSessions.userId, userId),
        refusedSessions(policy, now())
      )
    )
    .returning({ id: customShellSessions.id })

  return deleted.length
}

/**
 * The same deletion, for everybody at once and capped, which is what the
 * app-wide cleanup in `server/cleanup.ts` needs. Accounts that never come back
 * leave sessions nobody ever signs in to clear.
 *
 * The cap is applied by picking the ids first: Postgres has no `limit` on a
 * delete, and an uncapped one on a long-neglected app could sit there deleting
 * for the length of somebody's page load.
 */
export async function purgeRefusedSessions(
  limit: number,
  database: CustomShellDb = db,
  at: Date = now()
) {
  const policy = await readSessionPolicyRow(database)

  const doomed = database
    .select({ id: customShellSessions.id })
    .from(customShellSessions)
    .where(refusedSessions(policy, at))
    .limit(limit)

  const deleted = await database
    .delete(customShellSessions)
    .where(inArray(customShellSessions.id, doomed))
    .returning({ id: customShellSessions.id })

  return deleted.length
}

/**
 * The account's most recently used sessions, busiest first, with the number it
 * has in total.
 *
 * Sessions the app would refuse are left out but not deleted here: a read path
 * that writes would make simply opening the Security tab a delete. Signing in
 * is what clears them.
 */
export async function listUserSessions(
  userId: string,
  currentToken: string | undefined,
  database: CustomShellDb = db
): Promise<{ sessions: UserSession[]; total: number }> {
  const policy = await readSessionPolicyRow(database)
  const live = stillSignedIn(userId, policy, now())

  // The browser asking is always in this window: listing is itself a request,
  // and a request refreshes its own last-seen clock.
  const [rows, [counted]] = await Promise.all([
    database
      .select()
      .from(customShellSessions)
      .where(live)
      .orderBy(desc(customShellSessions.lastSeenAt))
      .limit(SESSION_LIST_LIMIT),
    database
      .select({ total: count() })
      .from(customShellSessions)
      .where(live),
  ])

  const currentHash = currentToken ? hashSessionToken(currentToken) : null

  return {
    // The token hash stays here. It is the only thing on the row that could
    // sign somebody in, so it must not travel out to the browser with the rest.
    sessions: rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt,
      lastSeenAt: row.lastSeenAt,
      isCurrent: currentHash != null && row.tokenHash === currentHash,
    })),
    total: counted?.total ?? rows.length,
  }
}

/**
 * Signs out every other browser, and answers how many of them were really still
 * signed in.
 *
 * The delete takes refused rows with it, which is the tidying we want. Counting
 * them would not be: telling somebody they just signed out fifty devices when
 * the list in front of them showed three is alarming and untrue.
 */
export async function signOutOtherDevices(
  userId: string,
  currentToken: string | undefined,
  database: CustomShellDb = db
) {
  const { total } = await listUserSessions(userId, currentToken, database)
  await deleteOtherSessions(userId, currentToken, database)

  // The browser asking is one of the live ones, and it is the one kept.
  return Math.max(total - 1, 0)
}

/**
 * Ends one other session.
 *
 * The where clause is the whole guard: it matches only a row this account owns
 * and only one that is not the browser asking, so a guessed id can neither sign
 * somebody else out nor sign this browser out of the page it is on.
 */
export async function deleteUserSession(
  userId: string,
  sessionId: string,
  currentToken: string | undefined,
  database: CustomShellDb = db
) {
  const conditions = [
    eq(customShellSessions.id, sessionId),
    eq(customShellSessions.userId, userId),
  ]
  if (currentToken) {
    conditions.push(
      ne(customShellSessions.tokenHash, hashSessionToken(currentToken))
    )
  }

  const [deleted] = await database
    .delete(customShellSessions)
    .where(and(...conditions))
    .returning({ id: customShellSessions.id })

  if (!deleted) {
    throw new Error("SESSION_NOT_FOUND")
  }
}

export async function findUserBySessionToken(
  token: string,
  database: CustomShellDb = db
): Promise<CustomShellUser | null> {
  return (await findSessionContextByToken(token, database))?.user ?? null
}

const MINUTE_MS = 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The idle clock is refreshed at most once a minute, so this read path does
 * not pay for a write on every request. Safe because an idle limit is never
 * shorter than MIN_SESSION_IDLE_MINUTES — normalizeSessionPolicy raises
 * anything lower — so a clock up to a minute behind cannot misjudge anyone.
 */
const LAST_SEEN_REFRESH_MS = MINUTE_MS

/**
 * The app-wide session limits (the Sessions card on General settings), read
 * fresh on every
 * request so tightening the policy reaches sessions that already exist.
 *
 * Read here with its own narrow query rather than through shell-settings.ts,
 * because that module imports this one and the sign-in check must not sit on
 * an import cycle.
 */
async function readSessionPolicyRow(database: CustomShellDb) {
  const [row] = await database
    .select({ settings: customShellSettings.settings })
    .from(customShellSettings)
    .where(eq(customShellSettings.key, DEFAULT_SETTINGS_KEY))
    .limit(1)

  const settings = row?.settings as { sessionPolicy?: unknown } | undefined
  return normalizeSessionPolicy(settings?.sessionPolicy)
}

export async function findSessionContextByToken(
  token: string,
  database: CustomShellDb = db
): Promise<SessionContext | null> {
  // Fetched together so the policy costs no extra round trip.
  const [policy, [session]] = await Promise.all([
    readSessionPolicyRow(database),
    database
      .select()
      .from(customShellSessions)
      .where(
        and(
          eq(customShellSessions.tokenHash, hashSessionToken(token)),
          gt(customShellSessions.expiresAt, now())
        )
      )
      .limit(1),
  ])

  if (!session) {
    return null
  }

  const timestamp = now()
  const ageLimitMs = policy.maxAgeDays * DAY_MS
  const idleLimitMs = policy.idleMinutes * MINUTE_MS
  const tooOld =
    ageLimitMs > 0 &&
    timestamp.getTime() - session.createdAt.getTime() >= ageLimitMs
  const tooIdle =
    idleLimitMs > 0 &&
    timestamp.getTime() - session.lastSeenAt.getTime() >= idleLimitMs

  if (tooOld || tooIdle) {
    // Deleted, not just refused: loosening the policy later must not bring
    // sessions that already ran out back to life.
    await database
      .delete(customShellSessions)
      .where(eq(customShellSessions.id, session.id))
    return null
  }

  // Keep the idle clock current even while no idle limit is set — switching
  // one on later has to judge people by when they really were last here.
  if (timestamp.getTime() - session.lastSeenAt.getTime() >= LAST_SEEN_REFRESH_MS) {
    await database
      .update(customShellSessions)
      .set({ lastSeenAt: timestamp })
      .where(eq(customShellSessions.id, session.id))
  }

  // One query for both people, so viewing as somebody costs no extra round trip.
  const ids = session.viewingAsUserId
    ? [session.userId, session.viewingAsUserId]
    : [session.userId]
  const rows = await database
    .select()
    .from(customShellUsers)
    .where(inArray(customShellUsers.id, ids))

  const owner = rows.find((row) => row.id === session.userId)

  // A suspended account, and one marked for deletion, are both treated as
  // signed out — so either takes effect immediately, even on a session that is
  // still inside its lifetime.
  if (!isActiveAccount(owner)) {
    return null
  }

  if (!session.viewingAsUserId) {
    return { user: owner, viewedBy: null }
  }

  const target = rows.find((row) => row.id === session.viewingAsUserId)

  // The rules that let it start are checked again here, every request. If the
  // member has since been suspended or made an admin — or the admin driving it
  // lost their own role — the view ends and they are back to being themselves,
  // rather than being signed out or handed admin powers.
  const canView =
    target && isAdmin(owner) && target.status === "active" && !isAdmin(target)

  if (!canView) {
    // Ended for good, not just ignored for this request. Left set, the view
    // would spring back to life the moment the member was unsuspended or
    // demoted — days later, with the admin having done nothing.
    await database
      .update(customShellSessions)
      .set({ viewingAsUserId: null })
      .where(eq(customShellSessions.id, session.id))
    return { user: owner, viewedBy: null }
  }

  return { user: target, viewedBy: owner }
}

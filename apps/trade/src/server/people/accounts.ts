import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import { PENDING_DELETION } from "@/lib/account-deletion"
import type { Role } from "@/lib/role-id"
import { roleLabel } from "@/lib/roles"
import { formatUtcDate } from "@/lib/format/format-time"
import {
  closeAccounts,
  purgeExpiredDeletions,
  restoreAccounts,
} from "@/server/people/account-deletion"
import { appUrlFor } from "@/server/app-url"
import { type CancelApi } from "@/server/billing/stripe"
import { db, type CustomShellDb } from "@/server/db"
import { sendAuthEmail } from "@/server/email/send"
import {
  subscriptionIsActive,
  subscriptionIsLive,
} from "@/server/billing/entitlements"
import { getDefaultPlan, getPlan } from "@/server/billing/plans"
import {
  customShellAiAllowanceOverrides,
  customShellPlans,
  customShellRateLimits,
  customShellSessions,
  customShellSubscriptions,
  customShellUsers,
} from "@/server/schema"
import {
  accountOnSite,
  emailTakenFor,
  hashPassword,
  now,
  uuid,
} from "@/server/auth/security"
import {
  createWorkspaceAuthToken,
  type AuthLinkContext,
} from "@/server/auth/link-expiry"
import { emitMemberEvent } from "@/server/automations/member-events"
import { recordSubscriptionEvent } from "@/server/billing/subscription-events"
import { listMemberTags } from "@/server/people/member-tags"
import { requireKnownRole } from "@/server/people/roles"
import { memberSiteFor } from "@/server/workspaces/for-request"
import {
  recordAdminAccountAction,
  sendAdminAccountAction,
} from "@/server/people/admin-action-notifications"

export type AccountSort =
  "name" | "email" | "role" | "status" | "plan" | "created"

export type AccountListQuery = {
  search: string
  role: "all" | Role
  status:
    | "all"
    | "active"
    | "unverified"
    | "suspended"
    | "pending_deletion"
    | "locked_out"
  page: number
  pageSize: number
  sort: AccountSort
  direction: "asc" | "desc"
  /**
   * The site whose people to list: its own members and every admin, since an
   * account belongs to the site it was made on. Left out, every account.
   */
  siteId?: string | null
}

export type AccountRow = {
  id: string
  email: string
  name: string
  tags: string[]
  role: string
  status: string
  /** When this account was marked for deletion, and null when it was not. */
  deletedAt: string | null
  emailVerified: boolean
  /**
   * False for an account that has never had a password set. Together with an
   * unverified email that is the invited-but-not-arrived state — the table
   * says so instead of showing a person who looks ready to sign in.
   */
  hasPassword: boolean
  planName: string
  planSlug: string
  planIsPaid: boolean
  subscriptionStatus: string | null
  subscriptionSource: string | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  /** True while their plan is on hold, which is why `planName` says free. */
  paused: boolean
  /** The plan waiting behind that pause, so the row can name it. */
  pausedPlanName: string | null
  lockedOut: boolean
  /** Their own monthly AI ceiling in cents, null when they follow their plan. */
  aiOverrideCents: number | null
  createdAt: string
}

export async function listAccounts(
  query: AccountListQuery,
  database: CustomShellDb = db
) {
  const filters: SQL[] = []
  if (query.siteId !== undefined) filters.push(accountOnSite(query.siteId))
  const search = query.search.trim()
  const lockedOut = exists(
    database
      .select({ one: sql`1` })
      .from(customShellRateLimits)
      .where(
        and(
          gt(customShellRateLimits.blockedUntil, now()),
          sql`${customShellRateLimits.key} like 'login:%'`,
          sql`right(${customShellRateLimits.key}, length(${customShellUsers.email})) = ${customShellUsers.email}`
        )
      )
  )

  if (search) {
    const pattern = `%${search}%`
    const match = or(
      ilike(customShellUsers.email, pattern),
      ilike(customShellUsers.name, pattern)
    )
    if (match) filters.push(match)
  }
  if (query.role !== "all") {
    filters.push(eq(customShellUsers.role, query.role))
  }
  if (query.status === "locked_out") {
    filters.push(sql`${customShellUsers.status} = 'active' and ${lockedOut}`)
  } else if (query.status === "unverified") {
    filters.push(
      sql`${customShellUsers.status} = 'active' and ${customShellUsers.emailVerifiedAt} is null`
    )
  } else if (query.status !== "all") {
    filters.push(eq(customShellUsers.status, query.status))
  }

  const where = filters.length ? and(...filters) : undefined
  const direction = query.direction === "asc" ? asc : desc
  const sortColumn = {
    name: customShellUsers.name,
    email: customShellUsers.email,
    role: customShellUsers.role,
    // The Status column shows a computed standing, so its sort ranks the same
    // ladder rather than the raw status word.
    status: sql`case
      when ${customShellUsers.status} = 'pending_deletion' then 4
      when ${customShellUsers.status} = 'suspended' then 3
      when ${lockedOut} then 2
      when ${customShellUsers.emailVerifiedAt} is null
        and coalesce(${customShellUsers.passwordHash}, '') = '' then 2
      when ${customShellUsers.emailVerifiedAt} is null then 1
      else 0
    end`,
    plan: customShellPlans.name,
    created: customShellUsers.createdAt,
  }[query.sort]

  const rows = await database
    .select({
      user: customShellUsers,
      subscription: customShellSubscriptions,
      plan: customShellPlans,
      aiOverride: customShellAiAllowanceOverrides,
      lockedOut,
    })
    .from(customShellUsers)
    .leftJoin(
      customShellAiAllowanceOverrides,
      eq(customShellAiAllowanceOverrides.userId, customShellUsers.id)
    )
    .leftJoin(
      customShellSubscriptions,
      eq(customShellSubscriptions.userId, customShellUsers.id)
    )
    .leftJoin(
      customShellPlans,
      eq(customShellPlans.id, customShellSubscriptions.planId)
    )
    .where(where)
    .orderBy(direction(sortColumn))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)

  const [totals] = await database
    .select({ total: count() })
    .from(customShellUsers)
    .where(where)

  const defaultPlan = await getDefaultPlan(database)
  const timestamp = now()

  const tagsByUser = await listMemberTags(
    rows.map((row) => row.user.id),
    database
  )
  const accounts = rows.map((row) =>
    toAccountRow(
      row,
      defaultPlan,
      timestamp,
      Boolean(row.lockedOut),
      tagsByUser.get(row.user.id) ?? []
    )
  )

  return { accounts, total: totals?.total ?? 0 }
}

/** One joined user row as the admin tables read it. */
type AccountJoin = {
  user: typeof customShellUsers.$inferSelect
  subscription: typeof customShellSubscriptions.$inferSelect | null
  plan: typeof customShellPlans.$inferSelect | null
  aiOverride?: typeof customShellAiAllowanceOverrides.$inferSelect | null
  lockedOut?: unknown
}

/**
 * The one place a joined row becomes an `AccountRow`. Somebody without a live
 * paid subscription reads as being on the default plan, whether or not they
 * have a subscription row at all.
 */
function toAccountRow(
  row: AccountJoin,
  defaultPlan: { name: string; slug: string } | null | undefined,
  timestamp: Date,
  lockedOut = false,
  tags: string[] = []
): AccountRow {
  const paid =
    Boolean(row.plan) && subscriptionIsActive(row.subscription, timestamp)
  // Not "paid but on hold" — a paused plan is not paid, which is exactly why
  // the row needs a second word for it or it reads as a plain free account.
  const paused = Boolean(
    row.subscription?.pausedAt &&
    subscriptionIsLive(row.subscription, timestamp)
  )

  return {
    id: row.user.id,
    email: row.user.email,
    name: row.user.name,
    tags,
    role: row.user.role,
    status: row.user.status,
    deletedAt: row.user.deletedAt?.toISOString() ?? null,
    emailVerified: Boolean(row.user.emailVerifiedAt),
    hasPassword: Boolean(row.user.passwordHash),
    planName: paid && row.plan ? row.plan.name : (defaultPlan?.name ?? "Free"),
    planSlug: paid && row.plan ? row.plan.slug : (defaultPlan?.slug ?? "free"),
    planIsPaid: paid,
    subscriptionStatus: paid ? (row.subscription?.status ?? null) : null,
    subscriptionSource: paid ? (row.subscription?.source ?? null) : null,
    currentPeriodEnd:
      paid && row.subscription?.currentPeriodEnd
        ? row.subscription.currentPeriodEnd.toISOString()
        : null,
    cancelAtPeriodEnd: paid
      ? Boolean(row.subscription?.cancelAtPeriodEnd)
      : false,
    paused,
    pausedPlanName: paused ? (row.plan?.name ?? null) : null,
    lockedOut,
    aiOverrideCents: row.aiOverride?.monthlyCents ?? null,
    createdAt: row.user.createdAt.toISOString(),
  }
}

/**
 * Adds a person directly, instead of waiting for them to register themselves.
 *
 * Without a password the account starts with no password at all — nothing typed
 * can match a null hash, so nobody can sign in to it until the emailed link has
 * set one. The link is the same one a password reset sends, and spending it
 * does two things at once: sets the password, and marks the email verified,
 * because opening a link that was mailed to the address proves the inbox is
 * theirs.
 *
 * When the admin types a password instead, the account is ready to sign in
 * straight away: the password is stored and the address is marked verified,
 * because there is no emailed link left to prove it and an unverified account
 * is refused at sign in. Nothing is emailed, so the admin has to pass the
 * password on themselves.
 */
export async function createAccountByAdmin(
  email: string,
  name: string,
  role: Role,
  /**
   * The site the account belongs to: the one the admin has open. An admin
   * account belongs to none, because one admin account runs every site.
   * Null for anyone else means the oldest site, the one the deployment's own
   * address stands for.
   */
  siteId: string | null,
  database: CustomShellDb = db,
  linkContext?: AuthLinkContext,
  password?: string
) {
  requireKnownRole(role)
  const accountSite = await siteForRole(role, siteId, database)
  // An address stays taken while a deleted account holding it can still be
  // restored, and frees up the moment that account is really gone — the same
  // order registration checks in.
  await purgeExpiredDeletions(database)

  // Taken on this site or by an admin; an admin's address must be free on
  // every site.
  if (await emailTakenFor({ id: "", siteId: accountSite }, email, database)) {
    throw new Error("ACCOUNT_EXISTS")
  }

  const createdAt = now()

  if (password) {
    const passwordHash = await hashPassword(password)
    const created = await database.transaction(async (tx) => {
      const [user] = await tx
        .insert(customShellUsers)
        .values({
          id: uuid(),
          email,
          name,
          role,
          siteId: accountSite,
          status: "active",
          passwordHash,
          // The admin vouching for the address stands in for the emailed link,
          // which is the only other thing that ever sets this.
          emailVerifiedAt: createdAt,
          createdAt,
          updatedAt: createdAt,
        })
        .returning({
          id: customShellUsers.id,
          name: customShellUsers.name,
          email: customShellUsers.email,
          currentWorkspaceId: customShellUsers.currentWorkspaceId,
          siteId: customShellUsers.siteId,
        })

      // The same event the emailed link fires when it verifies an address, so
      // an automation watching for members does not miss these accounts.
      await emitMemberEvent("verified", user, tx)
      return user
    })

    return { id: created.id, delivered: false }
  }

  const { userId, token } = await database.transaction(async (tx) => {
    const [user] = await tx
      .insert(customShellUsers)
      .values({
        id: uuid(),
        email,
        name,
        role,
        siteId: accountSite,
        status: "active",
        passwordHash: null,
        createdAt,
        updatedAt: createdAt,
      })
      .returning({ id: customShellUsers.id })

    return {
      userId: user.id,
      token: await createWorkspaceAuthToken(user.id, "reset_password", tx, {
        context: linkContext,
      }),
    }
  })

  let delivered: boolean
  try {
    delivered = (
      await sendAuthEmail(
        {
          kind: "new-account",
          to: email,
          recipientName: name,
          workspaceId: linkContext?.workspaceId ?? undefined,
          linkExpiry: linkContext?.expiry,
          showFailureReasonToAdmin: true,
          actionUrl: appUrlFor(
            `/reset-password?token=${encodeURIComponent(token)}`
          ),
        },
        // A failed send removes the fresh account below so the admin can try
        // again. Keeping its now-invalid password link for retry would lie.
        { retryOnFailure: false }
      )
    ).delivered
  } catch (deliveryError) {
    // The mail never went out, so the person could never get in. Dropping the
    // fresh row lets the admin simply try again, instead of being told the
    // account already exists when nobody can reach it.
    await database
      .delete(customShellUsers)
      .where(eq(customShellUsers.id, userId))
    throw deliveryError
  }

  // `delivered` is false only in development with email switched off, where
  // the link is printed to the server log instead — the dialog says which
  // happened so nobody waits on a mail that is not coming.
  return { id: userId, delivered }
}

export async function countOtherActiveAdmins(
  userId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select({ total: count() })
    .from(customShellUsers)
    .where(
      and(
        eq(customShellUsers.role, "admin"),
        eq(customShellUsers.status, "active"),
        ne(customShellUsers.id, userId)
      )
    )

  return row?.total ?? 0
}

/** The status on an account, or null when there is no such account. */
async function findAccountStatus(userId: string, database: CustomShellDb) {
  const [row] = await database
    .select({ status: customShellUsers.status })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
    .limit(1)

  return row?.status ?? null
}

/** Guards every change that could remove the last way into the admin area. */
async function requireAnotherAdmin(userId: string, database: CustomShellDb) {
  const [target] = await database
    .select({ role: customShellUsers.role })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
    .limit(1)

  if (!target) {
    throw new Error("USER_NOT_FOUND")
  }
  if (target.role !== "admin") {
    return
  }
  if ((await countOtherActiveAdmins(userId, database)) === 0) {
    throw new Error("LAST_ADMIN")
  }
}

/**
 * The site an account of this role belongs to: none for an admin, whose one
 * account runs every site, and otherwise the member site for the one given
 * (`memberSiteFor`: that site, or the oldest when none is given or the
 * deployment serves one site).
 */
async function siteForRole(
  role: Role,
  siteId: string | null,
  database: CustomShellDb
): Promise<string | null> {
  if (role === "admin") return null
  return memberSiteFor(siteId, database)
}

export async function updateUserRole(
  userId: string,
  role: Role,
  /**
   * The site the admin has open. An admin moved to any other role joins it,
   * because every account but an admin's belongs to one site.
   */
  siteId: string | null,
  database: CustomShellDb = db
) {
  requireKnownRole(role)
  if (role !== "admin") {
    await requireAnotherAdmin(userId, database)
  }

  const changedAt = now()
  const result = await database.transaction(async (tx) => {
    const [before] = await tx
      .select({
        role: customShellUsers.role,
        email: customShellUsers.email,
        siteId: customShellUsers.siteId,
      })
      .from(customShellUsers)
      .where(eq(customShellUsers.id, userId))
      .limit(1)
    // An admin's one account runs every site and is found on all of them, so
    // a member made an admin leaves their site, and their address must be free
    // on every other site first.
    if (
      before &&
      role === "admin" &&
      before.role !== "admin" &&
      (await emailTakenFor({ id: userId, siteId: null }, before.email, tx))
    ) {
      throw new Error("EMAIL_ON_ANOTHER_SITE")
    }
    const site =
      role === "admin"
        ? { siteId: null }
        : before && before.siteId === null
          ? { siteId: await siteForRole(role, siteId, tx) }
          : {}
    const [updated] = await tx
      .update(customShellUsers)
      .set({ role, updatedAt: changedAt, ...site })
      .where(
        and(eq(customShellUsers.id, userId), ne(customShellUsers.role, role))
      )
      .returning({ id: customShellUsers.id })

    if (updated) {
      return {
        id: updated.id,
        delivery: await recordAdminAccountAction(
          userId,
          {
            summary: `Your role changed to ${roleLabel(role)}.`,
            effect:
              role === "admin"
                ? "You can now open the admin area and manage the app."
                : before?.role === "admin"
                  ? "You no longer have access to the admin area."
                  : "What you see in the app changes to match.",
          },
          tx,
          changedAt
        ),
      }
    }

    const [existing] = await tx
      .select({ id: customShellUsers.id })
      .from(customShellUsers)
      .where(eq(customShellUsers.id, userId))
      .limit(1)
    return existing ? { id: existing.id, delivery: null } : null
  })

  if (!result) {
    throw new Error("USER_NOT_FOUND")
  }

  await sendAdminAccountAction(result.delivery)
  return { id: result.id, role }
}

export async function setUserStatus(
  userId: string,
  status: "active" | "suspended",
  database: CustomShellDb = db
) {
  if (status === "suspended") {
    await requireAnotherAdmin(userId, database)
  }

  // An account on its way out is not suspended or unsuspended from here. Its
  // status is the deletion clock, and the only two things that may move it are
  // restoring the account and purging it.
  const changedAt = now()
  const result = await database.transaction(async (tx) => {
    const [updated] = await tx
      .update(customShellUsers)
      .set({ status, updatedAt: changedAt })
      .where(
        and(
          eq(customShellUsers.id, userId),
          ne(customShellUsers.status, PENDING_DELETION),
          ne(customShellUsers.status, status)
        )
      )
      .returning({ id: customShellUsers.id })

    if (!updated) return { updated: null, delivery: null }

    if (status === "suspended") {
      // Drop their sessions too, so nothing keeps working on an open tab.
      await tx
        .delete(customShellSessions)
        .where(eq(customShellSessions.userId, userId))
    }

    const delivery = await recordAdminAccountAction(
      userId,
      status === "suspended"
        ? {
            summary: "Your account was suspended.",
            effect:
              "You were signed out everywhere and cannot sign in. Contact an administrator if you need help.",
          }
        : {
            summary: "Your account suspension was lifted.",
            effect: "You can sign in and use the app again.",
          },
      tx,
      changedAt
    )
    return { updated, delivery }
  })

  if (!result.updated) {
    const currentStatus = await findAccountStatus(userId, database)
    if (currentStatus === status) return { id: userId, status }
    throw new Error(
      currentStatus === PENDING_DELETION
        ? "ACCOUNT_PENDING_DELETION"
        : "USER_NOT_FOUND"
    )
  }

  await sendAdminAccountAction(result.delivery)
  return { id: result.updated.id, status }
}

/**
 * What deleting accounts did: how many were marked for deletion, and how many
 * were removed outright.
 *
 * Both happen through the same button. An ordinary account is marked and starts
 * its restore window; one that is already marked is the admin saying "no, now",
 * so it goes for good. That second case is also the manual purge — an admin
 * never has to wait out somebody's window.
 */
export type AccountDeletionResult = { marked: number; deleted: number }

export async function deleteUserAccount(
  actorId: string,
  userId: string,
  database: CustomShellDb = db,
  api?: CancelApi
): Promise<AccountDeletionResult> {
  return deleteUserAccounts(actorId, [userId], database, api)
}

/** Bulk delete for the table's multi-selection action. Same guards, one pass. */
export async function deleteUserAccounts(
  actorId: string,
  userIds: string[],
  database: CustomShellDb = db,
  api?: CancelApi
): Promise<AccountDeletionResult> {
  const targets = userIds.filter((userId) => userId !== actorId)
  if (targets.length === 0) {
    throw new Error("CANNOT_DELETE_SELF")
  }

  const rows = await database
    .select({ id: customShellUsers.id, status: customShellUsers.status })
    .from(customShellUsers)
    .where(inArray(customShellUsers.id, targets))

  if (rows.length === 0) {
    throw new Error("USER_NOT_FOUND")
  }

  for (const row of rows) {
    await requireAnotherAdmin(row.id, database)
  }

  // After the guards and before anything is removed: a plan cancelled for a
  // delete that then failed on "last admin" would be a plan taken away for
  // nothing. If Stripe refuses this, nothing below runs.
  const marked = await closeAccounts(
    actorId,
    rows.map((row) => row.id),
    database,
    api
  )

  const alreadyMarked = rows
    .filter((row) => row.status === PENDING_DELETION)
    .map((row) => row.id)
  const deleted = alreadyMarked.length
    ? await database
        .delete(customShellUsers)
        .where(inArray(customShellUsers.id, alreadyMarked))
        .returning({ id: customShellUsers.id })
    : []

  return { marked: marked.length, deleted: deleted.length }
}

/** Brings marked accounts back. Anything out of time is left alone. */
export async function restoreUserAccounts(
  userIds: string[],
  database: CustomShellDb = db
) {
  const changedAt = now()
  const { restored, deliveries } = await database.transaction(async (tx) => {
    const restored = await restoreAccounts(userIds, tx)
    const deliveries = []
    for (const user of restored) {
      deliveries.push(
        await recordAdminAccountAction(
          user.id,
          {
            summary: "Your account was restored.",
            effect:
              "Your account is active again. You can sign in and everything you owned is available again, but any paid plan cancelled during closure was not restored.",
          },
          tx,
          changedAt
        )
      )
    }
    return { restored, deliveries }
  })

  if (restored.length === 0) {
    throw new Error("RESTORE_WINDOW_PASSED")
  }

  await Promise.all(deliveries.map(sendAdminAccountAction))
  return { restored: restored.length }
}

/**
 * Puts someone on a paid plan without Stripe (comp accounts, staff, refunds in
 * progress). Marked `manual` so a later Stripe event replaces it cleanly.
 */
export async function grantManualPlan(
  userId: string,
  planId: string | null,
  expiresAt: Date | null,
  database: CustomShellDb = db
) {
  if (!planId) {
    const changedAt = now()
    const delivery = await database.transaction(async (tx) => {
      const [removed] = await tx
        .delete(customShellSubscriptions)
        .where(
          and(
            eq(customShellSubscriptions.userId, userId),
            eq(customShellSubscriptions.source, "manual")
          )
        )
        .returning({ planId: customShellSubscriptions.planId })

      // Only when there was actually a grant to take away. Saving "no granted
      // plan" on an account that never had one changed nothing, and a history
      // entry or notice for it would be a lie.
      if (!removed) return null

      const previous = removed.planId ? await getPlan(removed.planId, tx) : null
      await recordSubscriptionEvent(tx, {
        userId,
        kind: "grant_removed",
        planName: previous?.name ?? null,
        source: "admin",
      })
      return recordAdminAccountAction(
        userId,
        {
          summary: `${previous?.name ?? "Your granted plan"} was removed from your account.`,
          effect:
            "Your account is now on the free plan and paid features are no longer available.",
        },
        tx,
        changedAt
      )
    })

    await sendAdminAccountAction(delivery)

    return { planId: null }
  }

  const plan = await getPlan(planId, database)
  if (!plan) {
    throw new Error("PLAN_NOT_FOUND")
  }

  const timestamp = now()
  const values = {
    planId: plan.id,
    status: "active",
    source: "manual" as const,
    currentPeriodEnd: expiresAt,
    cancelAtPeriodEnd: false,
    updatedAt: timestamp,
  }

  const delivery = await database.transaction(async (tx) => {
    const [current] = await tx
      .select({
        planId: customShellSubscriptions.planId,
        source: customShellSubscriptions.source,
        currentPeriodEnd: customShellSubscriptions.currentPeriodEnd,
      })
      .from(customShellSubscriptions)
      .where(eq(customShellSubscriptions.userId, userId))
      .limit(1)
    if (
      current?.source === "manual" &&
      current.planId === plan.id &&
      current.currentPeriodEnd?.getTime() === expiresAt?.getTime()
    ) {
      return null
    }

    await tx
      .insert(customShellSubscriptions)
      .values({
        id: uuid(),
        userId,
        interval: "monthly",
        createdAt: timestamp,
        ...values,
      })
      .onConflictDoUpdate({
        target: customShellSubscriptions.userId,
        set: values,
      })

    await recordSubscriptionEvent(
      tx,
      {
        userId,
        kind: "plan_granted",
        planName: plan.name,
        detail: expiresAt?.toISOString() ?? null,
        source: "admin",
      },
      timestamp
    )
    return recordAdminAccountAction(
      userId,
      {
        summary: `${plan.name} was granted to your account.`,
        effect: expiresAt
          ? `Paid features are available until ${formatUtcDate(expiresAt)}. You will not be charged for this plan.`
          : "Paid features are available until an administrator removes the grant. You will not be charged for this plan.",
      },
      tx,
      timestamp
    )
  })

  await sendAdminAccountAction(delivery)

  return { planId: plan.id }
}

export type RevenueSummary = {
  totalUsers: number
  paidSubscribers: number
  trialing: number
  cancelling: number
  monthlyRecurringCents: number
  currency: string
  /**
   * How many people are paying for each plan. It used to carry that plan's
   * share of the money too, for a revenue-by-plan card on the Membership page —
   * both that card and that page are gone, and the app-wide total below is the
   * only money figure anything still shows.
   */
  planBreakdown: {
    planId: string
    planName: string
    subscribers: number
  }[]
}

/**
 * Monthly recurring revenue is derived from plan prices rather than Stripe
 * invoices: yearly plans are divided by twelve, and only subscriptions that are
 * actually live count.
 */
export async function loadRevenueSummary(
  database: CustomShellDb = db
): Promise<RevenueSummary> {
  const [userTotals] = await database
    .select({ total: count() })
    .from(customShellUsers)

  const rows = await database
    .select({
      subscription: customShellSubscriptions,
      plan: customShellPlans,
    })
    .from(customShellSubscriptions)
    .innerJoin(
      customShellPlans,
      eq(customShellPlans.id, customShellSubscriptions.planId)
    )

  const timestamp = now()
  const breakdown = new Map<
    string,
    { planId: string; planName: string; subscribers: number }
  >()

  let paidSubscribers = 0
  let trialing = 0
  let cancelling = 0
  let monthlyRecurringCents = 0
  let currency = "usd"

  for (const row of rows) {
    if (!subscriptionIsActive(row.subscription, timestamp)) {
      continue
    }

    paidSubscribers += 1
    currency = row.plan.currency
    if (row.subscription.status === "trialing") trialing += 1
    if (row.subscription.cancelAtPeriodEnd) cancelling += 1

    const monthlyCents =
      row.subscription.interval === "yearly"
        ? Math.round(row.plan.priceYearlyCents / 12)
        : row.plan.priceMonthlyCents

    // A usage price is a per-unit rate, not recurring revenue. Stripe works
    // out its variable invoice from meter events, so counting the unit price
    // here as monthly revenue would make the headline knowingly wrong.
    if (!row.plan.usageMeter) {
      monthlyRecurringCents += monthlyCents
    }

    const entry = breakdown.get(row.plan.id) ?? {
      planId: row.plan.id,
      planName: row.plan.name,
      subscribers: 0,
    }
    entry.subscribers += 1
    breakdown.set(row.plan.id, entry)
  }

  return {
    totalUsers: userTotals?.total ?? 0,
    paidSubscribers,
    trialing,
    cancelling,
    monthlyRecurringCents,
    currency,
    // Biggest plan first. It used to sort by that plan's money, which is gone;
    // people is the same ranking for anyone paying one price per plan, and the
    // only one still available.
    planBreakdown: [...breakdown.values()].sort(
      (a, b) => b.subscribers - a.subscribers
    ),
  }
}

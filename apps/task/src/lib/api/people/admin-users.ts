import { createServerFn } from "@tanstack/react-start"
import { createErrorMessage } from "../error-message"
import { z } from "zod"
import {
  describeAdminEmailDeliveryError,
  EMAIL_DELIVERY_NEEDS_ATTENTION,
  EMAIL_DELIVERY_RETRYABLE,
} from "@/lib/email/delivery-failure"

import {
  loadAccountDetail,
  type AccountDetail,
} from "@/server/people/account-detail"
import {
  createAccountByAdmin,
  deleteUserAccount,
  deleteUserAccounts,
  grantManualPlan,
  listAccounts,
  restoreUserAccounts,
  setUserStatus,
  updateUserRole,
  type AccountRow,
} from "@/server/people/accounts"
import {
  cancelSubscriptionByAdmin,
  setSubscriptionPaused,
  type CancelSubscriptionMode,
} from "@/server/billing/stripe"
import { listPlans } from "@/server/billing/plans"
import { enforcePasswordNotBreached } from "@/server/auth/breached-passwords"
import { adminGet, adminPost } from "@/server/guards"
import { readDashboardRowsPerPage } from "@/server/shell-settings"
import { ROLE_ID_PATTERN, type Role } from "@/lib/role-id"
import { MEMBER_TAG_LIMIT, MEMBER_TAG_MAX_LENGTH } from "@/lib/member-tags"
import { replaceMemberTags } from "@/server/people/member-tags"
import { memberSiteFor, workspaceIdForRequest } from "@/server/workspaces/for-request"
import { db } from "@/server/db"
import { getAuthLinkContext } from "@/server/auth/link-expiry"

// Types only — a runtime value re-exported from @/server/* would drag the
// database driver into the browser bundle and kill hydration app-wide.
export type { AccountDetail, AccountRow, CancelSubscriptionMode }

/** Plans an admin can hand out by hand, as the account modal lists them. */
export type AssignablePlan = { id: string; name: string; slug: string }

const listQuerySchema = z.object({
  search: z.string().trim().max(120).default(""),
  // Any stored role's shape, so the list filters by an app's roles too. A
  // role nobody holds simply matches nobody.
  role: z.union([z.literal("all"), z.string().regex(ROLE_ID_PATTERN)]).default("all"),
  status: z
    .enum([
      "all",
      "active",
      "unverified",
      "suspended",
      "pending_deletion",
      "locked_out",
    ])
    .default("all"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(5).max(100).default(25),
  sort: z
    .enum(["name", "email", "role", "status", "plan", "created"])
    .default("created"),
  direction: z.enum(["asc", "desc"]).default("desc"),
})

export type AccountListQueryInput = z.input<typeof listQuerySchema>

const getBaseAdminUserErrorMessage = createErrorMessage(
  {
    USER_NOT_FOUND: "That account no longer exists.",
    ACCOUNT_EXISTS: "An account already exists for this email.",
    EMAIL_NOT_CONFIGURED: "Email delivery is not configured yet.",
    [EMAIL_DELIVERY_NEEDS_ATTENTION]:
      "The set-password email could not be sent, so the account was not created. Email delivery needs attention.",
    [EMAIL_DELIVERY_RETRYABLE]:
      "The set-password email could not be sent, so the account was not created. Please try again shortly.",
    LAST_ADMIN: "You cannot remove the last admin.",
    // An admin's one account signs in on every site.
    EMAIL_ON_ANOTHER_SITE:
      "Another site has an account with this email, and an admin's account is used on every site. Change one of the two emails first.",
    UNKNOWN_ROLE: "This app has no such role.",
    CANNOT_DELETE_SELF: "You cannot delete your own account here.",
    PLAN_NOT_FOUND: "That plan no longer exists.",
    SUBSCRIPTION_NOT_FOUND: "This account has no paid plan to cancel.",
    SUBSCRIPTION_CANCEL_FAILED:
      "Stripe would not cancel a paid plan on one of those accounts, so nothing was deleted. Please try again in a moment.",
    ALREADY_ENDING:
      "This plan is already set to end when the paid period runs out.",
    ALREADY_PAUSED: "This plan is already paused.",
    NOT_PAUSED: "This plan is not paused.",
    CANNOT_PAUSE_GRANT:
      "A granted plan is not billed by anyone, so there is nothing to pause. Remove the grant instead.",
    CANNOT_PAUSE_TRIAL:
      "This account is on a free trial, so nothing is being billed yet.",
    // Not "cancelled" — pausing and starting again come back through here too.
    BILLING_NOT_CONFIGURED:
      "Stripe is not set up here, so this subscription cannot be changed from this screen.",
    ACCOUNT_PENDING_DELETION:
      "That account is scheduled for deletion. Restore it first.",
    RESTORE_WINDOW_PASSED:
      "That account was deleted too long ago to bring back.",
    MEMBER_TAG_LIMIT: `An account can have up to ${MEMBER_TAG_LIMIT} tags.`,
    MEMBER_TAG_TOO_LONG: `Keep each tag to ${MEMBER_TAG_MAX_LENGTH} characters or fewer.`,
    PASSWORD_BREACHED:
      "That password has shown up in a known data breach. Please pick a different one.",
  },
  "We could not update that account. Please try again."
)

export function getAdminUserErrorMessage(error: unknown) {
  return (
    describeAdminEmailDeliveryError(error, "The account was not created.") ??
    getBaseAdminUserErrorMessage(error)
  )
}

const listAccountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(listQuerySchema)
  .handler(async ({ data, context }) => {
    // The site the admin has open: its members, and the admins.
    return listAccounts({
      ...data,
      siteId: await memberSiteFor(await workspaceIdForRequest(context.user.id)),
    })
  })

/**
 * Users page data in one request: the first page of accounts.
 *
 * The page size is not passed in — the loader cannot know the configured
 * rows-per-page without another round trip, so it is read here and sent back,
 * which is what keeps the rows on screen and the footer's "1-10 of N" agreeing
 * on first paint.
 *
 * No plans: the account window loads its own, so the list does not fetch them
 * on every page turn against the chance that somebody opens one.
 */
const loadAdminUsersPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(listQuerySchema.omit({ pageSize: true }))
  .handler(async ({ data, context }) => {
    const pageSize = await readDashboardRowsPerPage()
    const accounts = await listAccounts({
      ...data,
      pageSize,
      siteId: await memberSiteFor(await workspaceIdForRequest(context.user.id)),
    })

    return { accounts, pageSize }
  })

/**
 * One account's window in one request: the person, their plan and their
 * storage, plus the plans that can be granted — so the window needs nothing
 * from whoever opened it beyond an id.
 */
const loadAccountDetailFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ userId: z.string().min(1).max(36) }))
  .handler(async ({ data }) => {
    const detail = await loadAccountDetail(data.userId)
    return { detail, plans: toAssignablePlans(await listPlans()) }
  })

function toAssignablePlans(
  plans: Awaited<ReturnType<typeof listPlans>>
): AssignablePlan[] {
  return plans
    .filter((plan) => plan.active && !plan.isDefault)
    .map((plan) => ({ id: plan.id, name: plan.name, slug: plan.slug }))
}

const createAccountFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      // Mirrors the registration form's email rule, lowercasing included, so
      // the duplicate check compares like with like.
      email: z.string().trim().toLowerCase().min(3).max(255).email(),
      name: z.string().trim().min(1).max(255),
      // The shape here; the app's list is checked by requireKnownRole.
      role: z.string().regex(ROLE_ID_PATTERN),
      // Absent when the admin leaves the field empty, which is the emailed
      // set-password link the shell has always sent. The rules match the ones
      // the sign-up and reset forms enforce.
      password: z.string().min(8).max(128).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    if (data.password) {
      await enforcePasswordNotBreached(data.password)
    }
    const workspaceId = await workspaceIdForRequest(context.user.id)
    return createAccountByAdmin(
      data.email,
      data.name,
      data.role,
      // A member made here belongs to the site the admin has open.
      workspaceId,
      db,
      await getAuthLinkContext(db, workspaceId),
      data.password
    )
  })

const updateRoleFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      // The shape here; the app's list is checked by requireKnownRole.
      role: z.string().regex(ROLE_ID_PATTERN),
    })
  )
  .handler(async ({ data, context }) => {
    // An admin moved to another role joins the site the admin has open.
    return updateUserRole(data.userId, data.role, await workspaceIdForRequest(context.user.id))
  })

const updateStatusFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      status: z.enum(["active", "suspended"]),
    })
  )
  .handler(async ({ data }) => {
    return setUserStatus(data.userId, data.status)
  })

const updateMemberTagsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      tags: z
        .array(z.string().max(MEMBER_TAG_MAX_LENGTH))
        .max(MEMBER_TAG_LIMIT),
    })
  )
  .handler(async ({ data }) => {
    return replaceMemberTags(data.userId, data.tags)
  })

const grantPlanFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      planId: z.string().min(1).max(36).nullable(),
      expiresAt: z.string().datetime().nullable().default(null),
    })
  )
  .handler(async ({ data }) => {
    return grantManualPlan(
      data.userId,
      data.planId,
      data.expiresAt ? new Date(data.expiresAt) : null
    )
  })

const cancelSubscriptionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      mode: z.enum(["period_end", "immediate"]),
    })
  )
  .handler(async ({ data }) => {
    return cancelSubscriptionByAdmin(data.userId, data.mode)
  })

/** Putting somebody else's plan on hold, or taking it off hold, as an admin. */
const setAccountPauseFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      userId: z.string().min(1).max(36),
      paused: z.boolean(),
    })
  )
  .handler(async ({ data }) => {
    return setSubscriptionPaused(data.userId, data.paused, "admin")
  })

const deleteAccountFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ userId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    return deleteUserAccount(context.user.id, data.userId)
  })

const deleteAccountsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ userIds: z.array(z.string().min(1).max(36)).min(1).max(100) })
  )
  .handler(async ({ data, context }) => {
    return deleteUserAccounts(context.user.id, data.userIds)
  })

const restoreAccountsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ userIds: z.array(z.string().min(1).max(36)).min(1).max(100) })
  )
  .handler(async ({ data }) => {
    return restoreUserAccounts(data.userIds)
  })

export function loadAdminUsersPage(
  query: Omit<AccountListQueryInput, "pageSize">
) {
  return loadAdminUsersPageFn({ data: query })
}

export function loadAdminAccountDetail(userId: string) {
  return loadAccountDetailFn({ data: { userId } })
}

export function listAdminAccounts(query: AccountListQueryInput) {
  return listAccountsFn({ data: query })
}

export function createAccountAsAdmin(
  email: string,
  name: string,
  role: Role,
  password?: string
) {
  return createAccountFn({ data: { email, name, role, password } })
}

export function updateAccountRole(userId: string, role: Role) {
  return updateRoleFn({ data: { userId, role } })
}

export function updateAccountStatus(
  userId: string,
  status: "active" | "suspended"
) {
  return updateStatusFn({ data: { userId, status } })
}

export function updateAccountMemberTags(userId: string, tags: string[]) {
  return updateMemberTagsFn({ data: { userId, tags } })
}

export function grantAccountPlan(
  userId: string,
  planId: string | null,
  expiresAt: string | null = null
) {
  return grantPlanFn({ data: { userId, planId, expiresAt } })
}

export function cancelAccountSubscription(
  userId: string,
  mode: CancelSubscriptionMode
) {
  return cancelSubscriptionFn({ data: { userId, mode } })
}

export function setAccountPlanPaused(userId: string, paused: boolean) {
  return setAccountPauseFn({ data: { userId, paused } })
}

export function deleteAccountAsAdmin(userId: string) {
  return deleteAccountFn({ data: { userId } })
}

export function deleteAccountsAsAdmin(userIds: string[]) {
  return deleteAccountsFn({ data: { userIds } })
}

export function restoreAccountsAsAdmin(userIds: string[]) {
  return restoreAccountsFn({ data: { userIds } })
}

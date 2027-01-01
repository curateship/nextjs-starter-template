import { and, asc, desc, eq, inArray, isNotNull, isNull, max, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import {
  isAccountSource,
  isRetiredReason,
  retiredReasonWords,
  type AccountSource,
  type AppealAnswer,
  type BanKind,
  type RetiredReason,
} from "@/lib/bans/options"
import { promoEmails } from "@/server/account-emails/schema"
import { cleanUpHeldBack } from "@/server/bans/clean-up"
import { promoBans } from "@/server/bans/schema"
import { closeTenancy, openTenancy, recordAccountEvent } from "@/server/bans/history"
import { atRiskSigns, brakedApps, slowReasons } from "@/server/bans/rules"
import { promoProfileFolders, promoProfiles, promoProxies } from "@/server/browser/schema"
import { promoPhoneActions, promoPhones } from "@/server/phones/schema"
import type { PhoneConnection } from "@/lib/phones/options"
import type { AccountImportance } from "@/lib/social/importance"
import {
  accountStatus,
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LABELS,
  detailsLine,
  missingDetails,
  passwordKept,
  SIGNED_OUT_WARNING,
  WORKING_DAYS,
  type AccountStatus,
  type AccountStatusView,
  type MissingDetail,
  type PasswordKept,
} from "@/lib/social/account-status"
import type { ProxyTestResult } from "@/lib/social/options"
import { MEDIUM_WARM_UP_DAYS } from "@/lib/social/medium/options"
import { LINKEDIN_SEEN_WORDS, LINKEDIN_WARM_UP_DAYS } from "@/lib/social/linkedin/options"
import { X_REACH_WORDS, X_WARM_UP_DAYS } from "@/lib/social/x/options"

import { samePasswordNames } from "./account-passwords"
import { refuseMixedProject, refuseMixedVoice } from "./apart"
import { moveHeldBack } from "./move-to-phone"
import type { PausedBy } from "./pause"
import { readBehaviour, warmUpEndsAt } from "./behaviour"
import { appWarmUpEndsAt } from "./phone-apps/posts"
import { xAccountBorn } from "./x/posting"
import { queueHealthCheck } from "./health"
import { promoAccounts, promoComments, promoProjects, promoVoices } from "./schema"
import { redditAccountResults, removalWarning, type RedditAccountResults } from "@/server/social/reddit/account-results"

/**
 * Every account as a list, on every platform: the Accounts dashboard, with
 * its Platform filter, and the status the Projects dashboard shows beside each
 * account. Tyler, 15 Oct 2026: "I think accounts should be on its own
 * dashboard with platform filtering". Only Reddit accounts exist so far.
 *
 * The browser profile and its proxy stay app-wide records. This reads them to
 * show what each account is plugged into, and never copies them onto the
 * account. Tyler, 5 Oct 2026: proxy and browser isolation is an app wide
 * feature, not just a Reddit feature.
 */

type AccountRow = typeof promoAccounts.$inferSelect

/** The phone an account is being moved to, beside the one it runs on. */
const movingPhone = alias(promoPhones, "moving_phone")

/**
 * Each account's status, worked out now. The warm-up is the same
 * `warmUpEndsAt` Post uses, and Working counts comments that reached Reddit.
 */
export async function accountStatuses(
  userId: string,
  accounts: ReadonlyArray<
    Pick<
      AccountRow,
      | "id"
      | "statusOverride"
      | "profileCheck"
      | "redditCreatedAt"
      | "platform"
      | "lastPostedAt"
      | "banScreenAt"
      | "shadowbanned"
      | "mediumJoinedAt"
      | "handle"
      | "xJoinedAt"
      | "signedInAt"
      | "xReach"
      | "linkedinSeen"
      | "createdAt"
    >
  >,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Map<string, AccountStatusView>> {
  const out = new Map<string, AccountStatusView>()
  if (!accounts.length) return out
  const behaviour = await readBehaviour(userId, db)
  const last = await db
    .select({ accountId: promoComments.accountId, at: max(promoComments.postedAt) })
    .from(promoComments)
    .where(
      and(
        eq(promoComments.userId, userId),
        eq(promoComments.status, "posted"),
        inArray(promoComments.accountId, accounts.map((account) => account.id))
      )
    )
    .groupBy(promoComments.accountId)
  const lastAt = new Map(last.map((row) => [row.accountId, row.at]))

  for (const account of accounts) {
    if (account.platform === "medium") {
      out.set(account.id, mediumAccountStatus(account, now))
      continue
    }
    if (account.platform === "x") {
      out.set(account.id, xAccountStatus(account, now))
      continue
    }
    if (account.platform === "linkedin") {
      out.set(account.id, linkedinAccountStatus(account, now))
      continue
    }
    // A YouTube channel has no warm-up (YouTube task): Banned, Working or Ready.
    if (account.platform === "youtube") {
      out.set(account.id, appAccountStatus(account, 0, now))
      continue
    }
    if (account.platform !== "reddit") {
      out.set(account.id, appAccountStatus(account, behaviour.appWarmUpDays, now))
      continue
    }
    out.set(
      account.id,
      accountStatus({
        statusOverride: account.statusOverride,
        profileCheck: account.profileCheck,
        warmUpEndsAt: warmUpEndsAt(account.redditCreatedAt, behaviour.warmUpDays, now),
        lastPromoCommentAt: lastAt.get(account.id) ?? null,
        now,
      })
    )
  }
  // At risk (Bans task, part 21), worked out on each read like the rest.
  // Banned wins, and a status a person set by hand stays theirs; the sign
  // is the line under it either way.
  const signs = await atRiskSigns(userId, accounts, db, now)
  for (const [accountId, sign] of signs) {
    const view = out.get(accountId)
    if (!view) continue
    out.set(accountId, view.status === "banned" || view.byHand ? { ...view, warning: view.warning ?? sign } : { status: "at_risk", byHand: false, warning: sign })
  }
  // A Reddit account whose comments keep being taken down in one subreddit says so (Features task Part 5),
  // under any status; a warning already there is the more serious one and stays.
  const results = await redditAccountResults(
    userId,
    accounts.filter((account) => account.platform === "reddit").map((account) => account.id),
    db
  )
  for (const [accountId, found] of results) {
    const view = out.get(accountId)
    const warning = removalWarning(found)
    if (view && warning && !view.warning) out.set(accountId, { ...view, warning })
  }
  // Ready or Working with nobody signed in says so; a warning already there is the more serious one and stays.
  for (const account of accounts) {
    const view = out.get(account.id)
    if (view && !account.handle && !view.warning && (view.status === "ready" || view.status === "working")) {
      out.set(account.id, { ...view, warning: SIGNED_OUT_WARNING })
    }
  }
  return out
}

/**
 * An Instagram or TikTok account's status: Banned once a ban screen stopped
 * it, Warming up for the days in the ⋮ of Projects, under Behaviour after it was added to
 * Promo (Bans task, part 19, the same `appWarmUpEndsAt` Post uses), Working
 * when it posted in the last week, and Ready otherwise. A shadowban the app
 * reports is the warning beside it.
 */
function appAccountStatus(
  account: Pick<AccountRow, "statusOverride" | "lastPostedAt" | "banScreenAt" | "shadowbanned" | "createdAt">,
  warmUpDays: number,
  now: Date
): AccountStatusView {
  const warning = account.shadowbanned ? "Shadowbanned: the app says its posts are hidden from people who do not follow it" : null
  if (account.statusOverride && ACCOUNT_STATUSES.includes(account.statusOverride)) {
    return { status: account.statusOverride, byHand: true, warning }
  }
  if (account.banScreenAt) return { status: "banned", byHand: false, warning }
  if (appWarmUpEndsAt(account, warmUpDays, now)) return { status: "warming_up", byHand: false, warning }
  const working = account.lastPostedAt !== null && now.getTime() - account.lastPostedAt.getTime() < WORKING_DAYS * 86_400_000
  return { status: working ? "working" : "ready", byHand: false, warning }
}

/**
 * A Medium account's status: Warming up for its first 7 days on Medium,
 * Banned once a ban screen stopped it, Working when it wrote in the last
 * week, and Ready otherwise. With no joined date read, it counts as warming,
 * since Post refuses it until the date is known.
 */
function mediumAccountStatus(
  account: Pick<AccountRow, "statusOverride" | "lastPostedAt" | "banScreenAt" | "mediumJoinedAt" | "handle">,
  now: Date
): AccountStatusView {
  if (account.statusOverride && ACCOUNT_STATUSES.includes(account.statusOverride)) {
    return { status: account.statusOverride, byHand: true, warning: null }
  }
  if (account.banScreenAt) return { status: "banned", byHand: false, warning: null }
  const ends = warmUpEndsAt(account.mediumJoinedAt, MEDIUM_WARM_UP_DAYS, now)
  if (ends || (ends === undefined && account.handle)) {
    return { status: "warming_up", byHand: false, warning: ends === undefined ? "Joined date not read yet" : null }
  }
  const working = account.lastPostedAt !== null && now.getTime() - account.lastPostedAt.getTime() < WORKING_DAYS * 86_400_000
  return { status: working ? "working" : "ready", byHand: false, warning: null }
}

/**
 * An X account's status: Warming up for its first 7 days on X (counted from
 * when X says it joined, or from when Promo first saw it signed in), Banned
 * once a lock screen stopped it, Working when it posted in the last week, and
 * Ready otherwise. The daily look's best guess that X hides it is the warning
 * beside it (part 42).
 */
function xAccountStatus(
  account: Pick<AccountRow, "statusOverride" | "lastPostedAt" | "banScreenAt" | "xJoinedAt" | "signedInAt" | "handle" | "xReach">,
  now: Date
): AccountStatusView {
  const warning = account.xReach === "hidden" || account.xReach === "folded" ? `${X_REACH_WORDS[account.xReach]}: Content's best guess, X never says` : null
  if (account.statusOverride && ACCOUNT_STATUSES.includes(account.statusOverride)) {
    return { status: account.statusOverride, byHand: true, warning }
  }
  if (account.banScreenAt) return { status: "banned", byHand: false, warning }
  const ends = warmUpEndsAt(xAccountBorn(account), X_WARM_UP_DAYS, now)
  if (ends || (ends === undefined && account.handle)) {
    return { status: "warming_up", byHand: false, warning: ends === undefined ? "Not seen signed in yet" : warning }
  }
  const working = account.lastPostedAt !== null && now.getTime() - account.lastPostedAt.getTime() < WORKING_DAYS * 86_400_000
  return { status: working ? "working" : "ready", byHand: false, warning }
}

/**
 * A LinkedIn account's status: Warming up for its first 7 days after Promo
 * first saw it signed in (LinkedIn shows nobody when an account joined),
 * Banned once a restriction screen stopped it, Working when it wrote in the
 * last week, and Ready otherwise. The weekly look's guess that its comments
 * no longer show is the warning beside it (LinkedIn task, part 46).
 */
function linkedinAccountStatus(
  account: Pick<AccountRow, "statusOverride" | "lastPostedAt" | "banScreenAt" | "signedInAt" | "handle" | "linkedinSeen">,
  now: Date
): AccountStatusView {
  const warning = account.linkedinSeen === "hidden" ? `${LINKEDIN_SEEN_WORDS.hidden} Content's best guess, LinkedIn never says` : null
  if (account.statusOverride && ACCOUNT_STATUSES.includes(account.statusOverride)) {
    return { status: account.statusOverride, byHand: true, warning }
  }
  if (account.banScreenAt) return { status: "banned", byHand: false, warning }
  const ends = warmUpEndsAt(account.signedInAt, LINKEDIN_WARM_UP_DAYS, now)
  if (ends || (ends === undefined && account.handle)) {
    return { status: "warming_up", byHand: false, warning: ends === undefined ? "Not seen signed in yet" : warning }
  }
  const working = account.lastPostedAt !== null && now.getTime() - account.lastPostedAt.getTime() < WORKING_DAYS * 86_400_000
  return { status: working ? "working" : "ready", byHand: false, warning }
}

export type RedditAccountRow = {
  id: string
  /** The network it is an account on, "reddit" for every account so far. */
  platform: string
  /** Without the u/ prefix. Empty when no name has been read. */
  handle: string
  status: AccountStatusView
  project: { id: string; name: string } | null
  /** Null when no profile was picked, or the one picked was deleted. */
  profile: {
    id: string
    name: string
    folder: { id: string; name: string } | null
    tags: string[]
  } | null
  /**
   * The phone it runs on instead of a profile, or null. Its folder and tags
   * are the same folders and tags profiles use.
   */
  phone: {
    id: string
    name: string
    folder: { id: string; name: string } | null
    tags: string[]
    connection: PhoneConnection
    simCarrier: string
  } | null
  /** The profile's proxy, or the phone's on Wi-Fi. Null when there is none. */
  proxy: { label: string; country: string; lastTestResult: ProxyTestResult | null } | null
  voice: { id: string; name: string } | null
  redditCreatedAt: Date | null
  /** When Medium says a Medium account joined. Null on every other network and until read. */
  mediumJoinedAt: Date | null
  /**
   * An X account's own: when X says it joined, whether it is paid (part 27),
   * whether it follows the people it replies to (part 44), every how-many-th
   * reply starts as Help only (part 24, 0 never), and the daily look's guess
   * whether X hides it (part 42, "" until read). Defaults on every other network.
   */
  x: { joinedAt: Date | null; paid: boolean; followBack: boolean; helpEvery: number; reach: "" | "seen" | "hidden" | "folded"; reachAt: Date | null }
  /**
   * A LinkedIn account's own: whether it has Premium (part 8), the weekly
   * look at whether its comments still show ("" until read, part 46), and
   * whether LinkedIn is asking it for its emailed code (part 4). Defaults on
   * every other network.
   */
  linkedin: { premium: boolean; seen: "" | "seen" | "hidden"; seenAt: Date | null; codeAsked: boolean }
  karma: number | null
  /**
   * Instagram's and TikTok's daily reading: followers, following, posts, and
   * whether the app's Account status page says its posts are hidden from
   * non-followers, with the page's words. All null on Reddit and until read.
   */
  followers: number | null
  following: number | null
  postCount: number | null
  shadowbanned: boolean | null
  shadowbanWords: string
  appHealthReadAt: Date | null
  /** When its phone first read it signed in, which holds back a profile change for a day. */
  signedInAt: Date | null
  lastPostedAt: Date | null
  /** When it was retired, or null while in use. */
  retiredAt: Date | null
  /** Paused by itself, through a paused project, through its network paused on the project, or null when it runs. */
  paused: PausedBy
  /** True when an authenticator secret is saved. The secret itself never leaves the server. */
  twoFactor: boolean
  /**
   * Its password (Features/16, Part 7): where it is kept, and whether one is
   * saved there. For a YouTube channel that is its Google email's. The
   * password itself leaves the server only through the eye beside it.
   */
  password: { kept: PasswordKept; saved: boolean }
  /** What it has no copy of (Part 10), for Filter's Missing row. Empty on a retired account. */
  missing: MissingDetail[]
  /** The other accounts that have its password, by name (Part 12). Empty when nobody else has it. */
  samePassword: string[]
  /**
   * The amber line beside its status, where "Signed out" shows: the same
   * password, else what is missing. Null when a more serious line is showing,
   * and on a retired account.
   */
  detailsLine: string | null
  /** The email it is signed up with (Emails task, part 1), or null when none is typed or read yet. */
  email: { id: string; address: string } | null
  /** The phone number bought for it (Numbers task), or null. The Get a number box reads the rest. */
  numberId: string | null
  /** When a phone found a ban screen and stopped it, with the screen's words, or null. */
  banScreen: { at: Date; words: string } | null
  /**
   * The ban that stopped it, from the Bans task's record (part 1), or null:
   * its kind, whether a picture was kept (part 10), the appeal (part 25),
   * and why Clean up cannot run now (part 6), empty when it can.
   */
  ban: {
    id: string
    kind: BanKind
    at: Date
    hasPicture: boolean
    appealedAt: Date | null
    appealNote: string
    appealAnswer: AppealAnswer | ""
    cleanUpHeldBack: string
  } | null
  /** Why it goes at half pace (parts 20, 23 and 24), or null at full pace. */
  slow: string | null
  /** Why it was retired, in words (part 15). Empty while in use; "Not recorded" for one retired before. */
  retiredReason: { key: RetiredReason | ""; words: string }
  /** Where it came from (part 16): '' not said, made or bought, the seller, and the price in cents. */
  source: { kind: AccountSource | ""; seller: string; priceCents: number | null }
  /** Important or throwaway (part 22 of the phone farm). */
  importance: AccountImportance
  /**
   * A move from its browser profile to a phone that has not finished
   * (part 31), with the phone's last answer to "who is signed in", or null.
   */
  move: {
    phone: { id: string; name: string }
    lastRead: { at: Date; status: string; handle: string | null; error: string } | null
    /** Why the move cannot finish now, even once the phone reads the account, or empty. */
    heldBack: string
  } | null
  /** How its comments did, on a Reddit account (Features task Part 5); null on every other network. */
  results: RedditAccountResults | null
}

/** The accounts in use on every platform, or with `retired` the retired ones too, oldest first. */
export async function listRedditAccounts(
  userId: string,
  options: { retired: boolean },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<RedditAccountRow[]> {
  const rows = await db
    .select({
      account: promoAccounts,
      projectName: promoProjects.name,
      projectPausedAt: promoProjects.pausedAt,
      projectPausedNetworks: promoProjects.pausedNetworks,
      profileName: promoProfiles.name,
      profileTags: promoProfiles.tags,
      phoneName: promoPhones.name,
      phoneTags: promoPhones.tags,
      phoneConnection: promoPhones.connection,
      phoneCarrier: promoPhones.simCarrier,
      movingPhoneName: movingPhone.name,
      folderId: promoProfileFolders.id,
      folderName: promoProfileFolders.name,
      proxyId: promoProxies.id,
      proxyLabel: promoProxies.label,
      proxyCountry: promoProxies.country,
      proxyTest: promoProxies.lastTestResult,
      voiceName: promoVoices.name,
      emailAddress: promoEmails.address,
      // Whether its email keeps a password and an authenticator. Only the answer is read, never either secret.
      emailHasPassword: sql<boolean>`coalesce(${promoEmails.passwordEncrypted} <> '', false)`,
      emailHasAuthenticator: sql<boolean>`coalesce(${promoEmails.totpSecretEncrypted} <> '', false)`,
    })
    .from(promoAccounts)
    .leftJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .leftJoin(movingPhone, eq(movingPhone.id, promoAccounts.movingToPhoneId))
    // An account is on a profile or a phone, never both, so whichever is set
    // gives the folder and the proxy.
    .leftJoin(
      promoProfileFolders,
      eq(promoProfileFolders.id, sql`coalesce(${promoProfiles.folderId}, ${promoPhones.folderId})`)
    )
    .leftJoin(promoProxies, eq(promoProxies.id, sql`coalesce(${promoProfiles.proxyId}, ${promoPhones.proxyId})`))
    .leftJoin(promoVoices, eq(promoVoices.id, promoAccounts.voiceId))
    .leftJoin(promoEmails, eq(promoEmails.id, promoAccounts.emailId))
    .where(
      and(
        eq(promoAccounts.userId, userId),
        ...(options.retired ? [] : [isNull(promoAccounts.retiredAt)])
      )
    )
    .orderBy(asc(promoAccounts.createdAt), asc(promoAccounts.id))

  const statuses = await accountStatuses(userId, rows.map((row) => row.account), db, now)
  const results = await redditAccountResults(
    userId,
    rows.flatMap((row) => (row.account.platform === "reddit" ? [row.account.id] : [])),
    db
  )
  const slow = await slowReasons(userId, rows.map((row) => row.account), db, now)
  const braked = await brakedApps(userId, db)
  const samePassword = await samePasswordNames(userId, db)
  const bans = await openBans(userId, rows.flatMap((row) => (row.account.banScreenAt ? [row.account.id] : [])), db)
  const reads = await lastSignInReads(
    userId,
    rows.flatMap((row) => (row.account.movingToPhoneId ? [row.account.movingToPhoneId] : [])),
    db
  )

  const heldBack = new Map<string, string>()
  for (const { account } of rows) {
    if (account.movingToPhoneId && !account.retiredAt) {
      heldBack.set(account.id, (await moveHeldBack(userId, account, account.movingToPhoneId, db)) ?? "")
    }
  }

  return rows.map((row) => {
    const { account } = row
    const status = statuses.get(account.id) ?? { status: null, byHand: false, warning: null }
    const kept = passwordKept(account.platform)
    const linkedEmail = Boolean(account.emailId && row.emailAddress !== null)
    const passwordSaved = kept === "own" ? Boolean(account.passwordEncrypted) : kept === "email" && linkedEmail && row.emailHasPassword
    const missing = account.retiredAt
      ? []
      : missingDetails({
          platform: account.platform,
          hasPassword: passwordSaved,
          // A YouTube channel's authenticator is its Google account's, which the email's record may hold instead.
          hasAuthenticator: Boolean(account.totpSecretEncrypted) || (kept === "email" && linkedEmail && row.emailHasAuthenticator),
          hasEmail: linkedEmail,
          bought: account.source === "bought",
          passwordChanged: account.passwordChangedAt !== null,
        })
    const sharedWith = samePassword.get(account.id) ?? []
    return {
      id: account.id,
      platform: account.platform,
      handle: account.handle,
      status,
      project:
        account.projectId && row.projectName !== null
          ? { id: account.projectId, name: row.projectName }
          : null,
      profile:
        account.profileId && row.profileName !== null
          ? {
              id: account.profileId,
              name: row.profileName,
              folder: row.folderId && row.folderName !== null ? { id: row.folderId, name: row.folderName } : null,
              tags: row.profileTags ?? [],
            }
          : null,
      phone:
        account.phoneId && row.phoneName !== null
          ? {
              id: account.phoneId,
              name: row.phoneName,
              folder: row.folderId && row.folderName !== null ? { id: row.folderId, name: row.folderName } : null,
              tags: row.phoneTags ?? [],
              connection: row.phoneConnection ?? "sim",
              simCarrier: row.phoneCarrier ?? "",
            }
          : null,
      proxy:
        row.proxyId !== null
          ? { label: row.proxyLabel ?? "", country: row.proxyCountry ?? "", lastTestResult: row.proxyTest }
          : null,
      voice: account.voiceId && row.voiceName !== null ? { id: account.voiceId, name: row.voiceName } : null,
      redditCreatedAt: account.redditCreatedAt,
      mediumJoinedAt: account.mediumJoinedAt,
      x: {
        joinedAt: account.xJoinedAt,
        paid: account.xPaid,
        followBack: account.xFollowBack,
        helpEvery: account.xHelpEvery,
        reach: account.xReach,
        reachAt: account.xReachAt,
      },
      linkedin: {
        premium: account.linkedinPremium,
        seen: account.linkedinSeen,
        seenAt: account.linkedinSeenAt,
        codeAsked: Boolean(account.linkedinCodeAskedAt),
      },
      karma: account.karma,
      followers: account.followers,
      following: account.following,
      postCount: account.postCount,
      shadowbanned: account.shadowbanned,
      shadowbanWords: account.shadowbanWords,
      appHealthReadAt: account.appHealthReadAt,
      signedInAt: account.signedInAt,
      lastPostedAt: account.lastPostedAt,
      retiredAt: account.retiredAt,
      paused: account.pausedAt
        ? "account"
        : braked.has(account.platform)
          ? "brake"
          : row.projectPausedAt
          ? "project"
          : (row.projectPausedNetworks ?? []).some((network) => network === account.platform)
            ? "network"
            : null,
      twoFactor: Boolean(account.totpSecretEncrypted),
      password: { kept, saved: passwordSaved },
      missing,
      samePassword: sharedWith,
      detailsLine: account.retiredAt
        ? null
        : detailsLine(status, { stoppedByBan: Boolean(account.banScreenAt), samePassword: sharedWith, missing }),
      email: account.emailId && row.emailAddress !== null ? { id: account.emailId, address: row.emailAddress } : null,
      numberId: account.phoneNumberId,
      banScreen: account.banScreenAt ? { at: account.banScreenAt, words: account.blockedReason } : null,
      ban: (account.banScreenAt && bans.get(account.id)) || null,
      slow: account.retiredAt || account.banScreenAt ? null : (slow.get(account.id) ?? null),
      retiredReason: account.retiredAt
        ? { key: isRetiredReason(account.retiredReason) ? account.retiredReason : "", words: retiredReasonWords(account.retiredReason, account.retiredNote) }
        : { key: "", words: "" },
      source: { kind: isAccountSource(account.source) ? account.source : "", seller: account.seller, priceCents: account.priceCents },
      importance: account.importance,
      move:
        account.movingToPhoneId && row.movingPhoneName !== null
          ? {
              phone: { id: account.movingToPhoneId, name: row.movingPhoneName },
              lastRead: reads.get(account.movingToPhoneId) ?? null,
              heldBack: heldBack.get(account.id) ?? "",
            }
          : null,
      results:
        account.platform === "reddit"
          ? (results.get(account.id) ?? { sent: 0, checked: 0, upvotes: 0, replies: 0, removed: 0, removedIn: [] })
          : null,
    }
  })
}

/** Each stopped account's newest ban that was not let run again or cleaned up. */
async function openBans(userId: string, accountIds: string[], db: CustomShellDb): Promise<Map<string, NonNullable<RedditAccountRow["ban"]>>> {
  const out = new Map<string, NonNullable<RedditAccountRow["ban"]>>()
  if (!accountIds.length) return out
  const rows = await db
    .select()
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), inArray(promoBans.accountId, accountIds), isNull(promoBans.letRunAt), isNull(promoBans.cleanedUpAt)))
    .orderBy(desc(promoBans.at))
  for (const ban of rows) {
    if (!ban.accountId || out.has(ban.accountId)) continue
    out.set(ban.accountId, {
      id: ban.id,
      kind: ban.kind,
      at: ban.at,
      hasPicture: Boolean(ban.pictureKey),
      appealedAt: ban.appealedAt,
      appealNote: ban.appealNote,
      appealAnswer: ban.appealAnswer,
      cleanUpHeldBack: (await cleanUpHeldBack(userId, ban.accountId, db)) ?? "",
    })
  }
  return out
}

/** The newest "who is signed in" each phone was asked, for a move that is waiting on it. */
async function lastSignInReads(
  userId: string,
  phoneIds: string[],
  db: CustomShellDb
): Promise<Map<string, { at: Date; status: string; handle: string | null; error: string }>> {
  const out = new Map<string, { at: Date; status: string; handle: string | null; error: string }>()
  if (!phoneIds.length) return out
  const rows = await db
    .selectDistinctOn([promoPhoneActions.phoneId], {
      phoneId: promoPhoneActions.phoneId,
      at: promoPhoneActions.createdAt,
      status: promoPhoneActions.status,
      result: promoPhoneActions.result,
      error: promoPhoneActions.error,
    })
    .from(promoPhoneActions)
    .where(
      and(
        eq(promoPhoneActions.userId, userId),
        eq(promoPhoneActions.action, "reddit/state"),
        inArray(promoPhoneActions.phoneId, phoneIds)
      )
    )
    .orderBy(promoPhoneActions.phoneId, desc(promoPhoneActions.createdAt))
  for (const row of rows) {
    const handle = typeof row.result?.handle === "string" && row.result.handle ? row.result.handle : null
    out.set(row.phoneId, { at: row.at, status: row.status, handle, error: row.error })
  }
  return out
}

export type BulkAnswer = { completed: string[]; skipped: string[] }

/** The person's own accounts among these ids. */
async function ownIds(userId: string, ids: string[], db: CustomShellDb): Promise<string[]> {
  if (!ids.length) return []
  const rows = await db
    .select({ id: promoAccounts.id })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, ids)))
  return rows.map((row) => row.id)
}

/**
 * Sets a status by hand on each account, or with null lets the app decide
 * again. One request for any number. The status is a label: it never changes
 * what Post or the warm-up allow.
 */
export async function setAccountsStatus(
  userId: string,
  ids: string[],
  status: AccountStatus | null,
  db: CustomShellDb = defaultDb
): Promise<BulkAnswer> {
  if (status !== null && !(status in ACCOUNT_STATUS_LABELS)) throw new Error("Unknown status.")
  const owned = await ownIds(userId, ids, db)
  if (owned.length) {
    await db
      .update(promoAccounts)
      .set({ statusOverride: status, updatedAt: new Date() })
      .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, owned)))
  }
  return { completed: owned, skipped: ids.filter((id) => !owned.includes(id)) }
}

/**
 * Retires accounts, or with `retire` false brings them back. A retired account
 * leaves every list and picker, never posts and never warms up. Its comments
 * stay, on the Comments dashboard and counted against it.
 *
 * Retiring asks why (Bans task, part 15): banned, sold, given up, or other
 * with a short note. It closes the account's row on its phone as retired
 * (part 2) and writes a line in its own history (part 14). Bringing one back
 * clears the reason and opens a fresh row on the phone it is still on.
 */
export async function retireAccounts(
  userId: string,
  ids: string[],
  retire: boolean,
  db: CustomShellDb = defaultDb,
  why: { reason: RetiredReason; note: string } | null = null,
  now: Date = new Date()
): Promise<BulkAnswer> {
  if (!ids.length) return { completed: [], skipped: [] }
  if (retire && !why) throw new Error("Pick why the account is retired: banned, sold, given up, or other.")
  if (why && !isRetiredReason(why.reason)) throw new Error("Pick why the account is retired: banned, sold, given up, or other.")
  const note = why?.reason === "other" ? why.note.trim().slice(0, 200) : ""
  if (!retire) {
    // Coming back must not mix the groups: the project or voice may have
    // taken an account of the other group while this one was retired.
    const returning = await db
      .select()
      .from(promoAccounts)
      .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, ids), isNotNull(promoAccounts.retiredAt)))
    for (const account of returning) {
      await refuseMixedProject(userId, account, account.projectId, db)
      await refuseMixedVoice(userId, account, account.voiceId, db)
    }
  }
  const changed = await db
    .update(promoAccounts)
    // A retired account's waiting move to a phone ends, so the phone is free again.
    .set({
      retiredAt: retire ? now : null,
      retiredReason: retire && why ? why.reason : "",
      retiredNote: note,
      ...(retire ? { movingToPhoneId: null } : {}),
      updatedAt: now,
    })
    .where(
      and(
        eq(promoAccounts.userId, userId),
        inArray(promoAccounts.id, ids),
        retire ? isNull(promoAccounts.retiredAt) : isNotNull(promoAccounts.retiredAt)
      )
    )
    .returning({ id: promoAccounts.id, phoneId: promoAccounts.phoneId, platform: promoAccounts.platform, handle: promoAccounts.handle })
  for (const account of changed) {
    if (retire) {
      await closeTenancy(userId, account.id, "retired", db, now)
      await recordAccountEvent(userId, account.id, "retired", `Retired: ${retiredReasonWords(why?.reason ?? "", note)}.`, db, now)
    } else {
      if (account.phoneId) await openTenancy(userId, account, account.phoneId, db, now)
      await recordAccountEvent(userId, account.id, "retired", "Brought back.", db, now)
    }
  }
  const completed = changed.map((row) => row.id)
  return { completed, skipped: ids.filter((id) => !completed.includes(id)) }
}

/**
 * Queues a health reading for each account, the same one Check now asks for
 * in an account's right panel. An account already being read, or retired,
 * is skipped.
 */
export async function checkAccountsNow(
  userId: string,
  ids: string[],
  db: CustomShellDb = defaultDb
): Promise<BulkAnswer> {
  if (!ids.length) return { completed: [], skipped: [] }
  const rows = await db
    .select({ id: promoAccounts.id })
    .from(promoAccounts)
    .where(
      and(
        eq(promoAccounts.userId, userId),
        inArray(promoAccounts.id, ids),
        isNull(promoAccounts.retiredAt)
      )
    )
  const completed: string[] = []
  for (const row of rows) {
    if (await queueHealthCheck(userId, row.id, db)) completed.push(row.id)
  }
  return { completed, skipped: ids.filter((id) => !completed.includes(id)) }
}

/**
 * Where an account came from (Bans task, part 16): made or bought, the
 * seller's name and the price in cents, saved as they change. A made
 * account has no seller or price.
 */
export async function setAccountSource(
  userId: string,
  accountId: string,
  input: { source: AccountSource | ""; seller: string; priceCents: number | null },
  db: CustomShellDb = defaultDb
): Promise<void> {
  if (input.source && !isAccountSource(input.source)) throw new Error("An account is made or bought.")
  const bought = input.source === "bought"
  const updated = await db
    .update(promoAccounts)
    .set({
      source: input.source,
      seller: bought ? input.seller.trim().slice(0, 120) : "",
      priceCents: bought && input.priceCents !== null && input.priceCents >= 0 ? Math.round(input.priceCents) : null,
      updatedAt: new Date(),
    })
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .returning({ id: promoAccounts.id })
  if (!updated.length) throw new Error("That account is not there any more.")
}

/** Swaps the voice an account drafts with, or with null leaves it drafting plainly. */
export async function setAccountVoice(
  userId: string,
  accountId: string,
  voiceId: string | null,
  db: CustomShellDb = defaultDb
): Promise<void> {
  if (voiceId) {
    const [voice] = await db
      .select({ id: promoVoices.id })
      .from(promoVoices)
      .where(and(eq(promoVoices.id, voiceId), eq(promoVoices.userId, userId)))
      .limit(1)
    if (!voice) throw new Error("That voice does not exist.")
    const [account] = await db
      .select({
        id: promoAccounts.id,
        handle: promoAccounts.handle,
        importance: promoAccounts.importance,
        movingToPhoneId: promoAccounts.movingToPhoneId,
      })
      .from(promoAccounts)
      .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
      .limit(1)
    if (!account) throw new Error("That account is not there any more.")
    await refuseMixedVoice(userId, account, voiceId, db)
  }
  const updated = await db
    .update(promoAccounts)
    .set({ voiceId, updatedAt: new Date() })
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .returning({ id: promoAccounts.id })
  if (!updated.length) throw new Error("That account is not there any more.")
}

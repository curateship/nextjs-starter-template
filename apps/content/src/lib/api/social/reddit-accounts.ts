import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { adminGet, adminPost } from "@/server/guards"
import { listProfiles } from "@/server/browser/profiles"
import { phonesFreeFor } from "@/server/phones/phones"
import { accountsByProfile, addAccount, setAccountRunsOn } from "@/server/social/accounts"
import { removeAccountPassword, revealAccountPassword, saveAccountPassword } from "@/server/social/account-passwords"
import {
  checkAccountsNow,
  listRedditAccounts,
  retireAccounts,
  setAccountSource,
  setAccountVoice,
  setAccountsStatus,
  type BulkAnswer,
  type RedditAccountRow,
} from "@/server/social/account-list"
import { readBehaviour } from "@/server/social/behaviour"
import { setAccountsPaused } from "@/server/social/pause"
import { listVoices } from "@/server/social/voices"
import { ACCOUNT_SOURCES, RETIRED_REASONS, type RetiredReason } from "@/lib/bans/options"
import { ACCOUNT_STATUSES } from "@/lib/social/account-status"
import { aNetwork, handleWords, isPhoneAppNetwork, NETWORK_NAMES, NETWORKS, type Network } from "@/lib/social/networks"
import { kindList, ruleRefusal, type NetworkRule } from "@/lib/browser/proxy-rules"
import { readProxySettings } from "@/server/browser/proxy-settings"
import { GRADE_RANK, GRADE_WORDS, type ProxyGrade } from "@/lib/browser/proxy-quality"
import { PROXY_KINDS } from "@/lib/social/options"
import { clearBanScreen } from "@/server/phones/health"
import { markImportant } from "@/server/social/apart"
import { cancelMoveToPhone, checkMoveToPhone, startMoveToPhone } from "@/server/social/move-to-phone"
import { currentCodes, removeTwoFactor, saveTwoFactor, type CurrentCode } from "@/server/social/two-factor"
import { listLinkedinSearchers } from "@/server/social/linkedin/searchers"
import { listSearchers } from "@/server/social/x/searchers"
import { passReaderWritten } from "@/lib/social/refusal-words"

import { createErrorMessage } from "../error-message"

export type { BulkAnswer, CurrentCode, RedditAccountRow }

/**
 * The Reddit accounts dashboard's endpoints: every account with its status
 * and what it is plugged into, adding one, and the actions on ticked rows.
 * Admin only, like every Reddit endpoint. Each multi-row action is one
 * request answering with what changed and what did not.
 */

export const getRedditAccountsErrorMessage = passReaderWritten(createErrorMessage(
  {
    "already has a Reddit account in it": "That profile already has a Reddit account in it. Pick another, or make a new profile.",
    "already has a Reddit account on it": "That phone already has a Reddit account on it. Pick another.",
    "already has an Instagram account on it": "That phone already has an Instagram account on it. Pick another.",
    "already has a TikTok account on it": "That phone already has a TikTok account on it. Pick another.",
    "runs on a phone only": "Instagram and TikTok accounts run on a phone only. Pick a phone.",
    "Pick the phone the": "Pick the phone the account runs on.",
    "phone does not exist": "That phone is not there any more. Pick another.",
    "never both": "An account runs on a browser profile or a phone, never both.",
    "Pick the browser profile or the phone": "Pick the browser profile or the phone the account runs on.",
    "browser profile does not exist": "That browser profile is not there any more. Pick another.",
    "voice does not exist": "That voice is not there any more. Pick another.",
    "is the reader browser": "That profile is the reader browser, which stays signed in to nobody. Pick another, or change the reader in the ⋮ of Projects, under Behaviour.",
    "account is not there any more": "That account is not there any more. Reload the page.",
    "There is no reader browser": "Pick a reader browser first, in the ⋮ of Projects, under Behaviour. A health reading needs one.",
    "not an authenticator secret": "That is not an authenticator secret. Paste the letters the site showed, or the otpauth:// link from its QR code.",
    "kind of code Content does not make": "That link asks for a kind of code Content does not make. Paste the secret letters instead.",
    ENCRYPTION_NOT_CONFIGURED: "This server has no encryption key set, so a secret can't be kept.",
    SECRET_UNREADABLE: "The saved password can no longer be read, because this server's key changed since it was saved. Type it in again.",
    "Type the password first": "Type the password first.",
    "500 characters at most": "A password can be 500 characters at most.",
    "has no password to keep": "A Medium account signs in with an emailed link, so it has no password to keep.",
    "Save the password on that email": "A YouTube channel signs in with its Google email. Save the password on that email.",
    "not stopped by a ban screen": "That account is not stopped any more. Reload the page.",
    "is the self-test phone": "That phone is the self-test phone, which carries only its test account. Pick another phone, or change the self-test phone in the ⋮ of Anti Detect, under Phones.",
    "is held": "That phone is held. Release it on the Anti Detect dashboard's Phones first.",
    "phone is offline": "That phone is offline. Plug it in and answer the question on its screen: Allow USB debugging on an Android, Trust this computer on an iPhone.",
    "has not checked in": "The rack has not checked in for a minute. Check the computer the phones are plugged into.",
    "not on a connected rack": "That phone is not on a connected rack.",
  },
  "Something went wrong with the account. Check your connection and try again."
))

export type RedditAccountsPage = {
  accounts: RedditAccountRow[]
  /** Every voice, for the menu on each row and the Add account window. */
  voices: Array<{ id: string; name: string }>
  /**
   * Profiles that could hold a new account on each network: none of that
   * network in them, and not the reader. Empty for the phone-only networks.
   * YouTube's are only those going out through an ISP proxy (`isp-only.ts`).
   */
  freeProfiles: Record<Network, Array<{ id: string; name: string; note?: string; proxy: { id: string; name: string } | null }>>
  /**
   * What each network's list leaves out under its proxy rule (the ⋮ of Anti Detect,
   * under Proxies), said under Runs on, or null when it leaves nothing out.
   */
  ruleNotes: Record<Network, string | null>
  /** Phones that could hold a new account on each network: none of that network on them yet. */
  freePhones: Record<Network, Array<{ id: string; name: string; note: string }>>
}

function gradeOrder(grade: ProxyGrade | null | undefined): number {
  return grade ? GRADE_RANK[grade] : 1.5
}

/** The line under Runs on saying what a network's rule leaves out. */
function ruleNote(network: Network, rule: NetworkRule): string | null {
  const kinds = rule.kinds.length < PROXY_KINDS.length ? ` on ${kindList(rule.kinds)}` : ""
  const grade = rule.lowest === "good" ? " graded Good" : ""
  return `Only browser profiles${kinds}${grade ? ` with a proxy${grade}` : ""} are listed, and none on a Bad proxy: ${NETWORK_NAMES[network]}'s rule in the ⋮ of Anti Detect, under Proxies. A phone can use any connection.`
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ retired: z.boolean() }))
  .handler(async ({ context, data }): Promise<RedditAccountsPage> => {
    const userId = context.user.id
    const [accounts, voices, profiles, behaviour] = await Promise.all([
      listRedditAccounts(userId, { retired: data.retired }),
      listVoices(userId),
      listProfiles(userId),
      readBehaviour(userId),
    ])
    const holders = await accountsByProfile(userId, profiles.map((profile) => profile.id))
    const { rules } = await readProxySettings()
    // The accounts each proxy already carries, by network, for the warning
    // when a second one of a network would join (Proxy quality, part 37).
    const carried = new Map<string, Array<{ platform: string; handle: string }>>()
    for (const profile of profiles) {
      if (!profile.proxy) continue
      const list = carried.get(profile.proxy.id) ?? []
      list.push(...(holders.get(profile.id) ?? []))
      carried.set(profile.proxy.id, list)
    }
    // A profile that searches X or LinkedIn only ever reads, so it holds no account of any network.
    const searchers = new Set(
      [...(await listSearchers(userId)), ...(await listLinkedinSearchers(userId))].map((searcher) => searcher.profileId)
    )
    return {
      accounts,
      voices: voices.map(({ id, name }) => ({ id, name })),
      freeProfiles: Object.fromEntries(
        NETWORKS.map((network) => [
          network,
          isPhoneAppNetwork(network)
            ? []
            : profiles
                .filter((profile) => profile.id !== behaviour.readerProfileId && !searchers.has(profile.id))
                .filter((profile) => !(holders.get(profile.id) ?? []).some((other) => other.platform === network))
                // Its proxy's kind and grade under the network's rule; Bad never (parts 31 and 39).
                .filter((profile) =>
                  profile.proxy
                    ? !ruleRefusal(network, rules[network], { name: profile.proxy.label, kind: profile.proxy.kind, grade: profile.proxy.grade }, true)
                    : rules[network].kinds.length === PROXY_KINDS.length
                )
                // Good first, then Watch, then not checked yet (part 28).
                .sort((a, b) => gradeOrder(b.proxy?.grade) - gradeOrder(a.proxy?.grade))
                .map(({ id, name, proxy }) => {
                  const same = proxy ? (carried.get(proxy.id) ?? []).find((other) => other.platform === network) : undefined
                  const grade = proxy?.grade ? GRADE_WORDS[proxy.grade] : null
                  const note = same
                    ? `its proxy already carries ${handleWords(network, same.handle) || `${aNetwork(network)} account`}`
                    : grade
                      ? `${grade}${proxy?.country ? `, ${proxy.country}` : ""}`
                      : undefined
                  return { id, name, proxy: proxy ? { id: proxy.id, name: proxy.label || proxy.host } : null, ...(note ? { note } : {}) }
                }),
        ])
      ) as RedditAccountsPage["freeProfiles"],
      ruleNotes: Object.fromEntries(
        NETWORKS.map((network) => [network, isPhoneAppNetwork(network) ? null : ruleNote(network, rules[network])])
      ) as RedditAccountsPage["ruleNotes"],
      freePhones: {
        reddit: await phonesFreeFor(userId, null),
        instagram: await phonesFreeFor(userId, null, undefined, "instagram"),
        tiktok: await phonesFreeFor(userId, null, undefined, "tiktok"),
        medium: await phonesFreeFor(userId, null, undefined, "medium"),
        x: await phonesFreeFor(userId, null, undefined, "x"),
        linkedin: await phonesFreeFor(userId, null, undefined, "linkedin"),
        threads: await phonesFreeFor(userId, null, undefined, "threads"),
        youtube: await phonesFreeFor(userId, null, undefined, "youtube"),
      },
    }
  })

/** The list, with the retired accounts too when `retired` is true. */
export function loadRedditAccounts(retired: boolean) {
  return loadFn({ data: { retired } })
}

/** Where an account runs: one browser profile or one phone, never both. */
const runsOn = {
  profileId: z.string().min(1).nullable(),
  phoneId: z.string().min(1).nullable(),
}

const addFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ...runsOn,
      voiceId: z.string().min(1).nullable(),
      platform: z.enum(NETWORKS),
      // Where it came from (Bans task, part 16).
      source: z
        .object({ kind: z.enum(["", ...ACCOUNT_SOURCES]), seller: z.string().max(120), priceCents: z.number().int().min(0).max(100_000_000).nullable() })
        .nullable()
        .default(null),
      // The email it signs up with (Emails task, part 1), '' for none yet.
      email: z.string().trim().max(254).default(""),
      // A number bought for it in the add-account window (Numbers task, part 3), or null.
      numberId: z.string().min(1).max(36).nullable().default(null),
    })
  )
  .handler(async ({ context, data }): Promise<{ id: string }> => {
    const id = await addAccount(context.user.id, data)
    if (data.source?.kind) await setAccountSource(context.user.id, id, { source: data.source.kind, seller: data.source.seller, priceCents: data.source.priceCents })
    return { id }
  })

/** Adds an account: Reddit on a browser profile or a phone, Instagram or TikTok on a phone only. */
export function addRedditAccount(data: {
  profileId: string | null
  phoneId: string | null
  voiceId: string | null
  platform: Network
  source?: { kind: "" | "made" | "bought"; seller: string; priceCents: number | null } | null
  email?: string
  numberId?: string | null
}) {
  return addFn({ data })
}

const runsOnFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1), ...runsOn }))
  .handler(async ({ context, data }): Promise<void> =>
    setAccountRunsOn(context.user.id, data.accountId, { profileId: data.profileId, phoneId: data.phoneId })
  )

/** Moves an account to another browser profile or phone. */
export function setRedditAccountRunsOn(accountId: string, runsOnPick: { profileId: string | null; phoneId: string | null }) {
  return runsOnFn({ data: { accountId, ...runsOnPick } })
}

const ids = z.array(z.string().min(1)).min(1).max(200)

const statusFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids, status: z.enum(ACCOUNT_STATUSES).nullable() }))
  .handler(async ({ context, data }): Promise<BulkAnswer> =>
    setAccountsStatus(context.user.id, data.ids, data.status)
  )

/** Sets a status by hand, or with null lets the app decide again. */
export function setRedditAccountsStatus(
  accountIds: string[],
  status: (typeof ACCOUNT_STATUSES)[number] | null
) {
  return statusFn({ data: { ids: accountIds, status } })
}

const checkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids }))
  .handler(async ({ context, data }): Promise<BulkAnswer> => checkAccountsNow(context.user.id, data.ids))

export function checkRedditAccounts(accountIds: string[]) {
  return checkFn({ data: { ids: accountIds } })
}

const retireFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids,
      retire: z.boolean(),
      why: z.object({ reason: z.enum(RETIRED_REASONS), note: z.string().max(200) }).nullable().default(null),
    })
  )
  .handler(async ({ context, data }): Promise<BulkAnswer> =>
    retireAccounts(context.user.id, data.ids, data.retire, undefined, data.why)
  )

/** Retires accounts with why (Bans task, part 15), or with `retire` false brings them back. */
export function retireRedditAccounts(accountIds: string[], retire: boolean, why: { reason: RetiredReason; note: string } | null = null) {
  return retireFn({ data: { ids: accountIds, retire, why } })
}

const pauseFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids, paused: z.boolean() }))
  .handler(async ({ context, data }): Promise<BulkAnswer> =>
    setAccountsPaused(context.user.id, data.ids, data.paused)
  )

/**
 * Pauses accounts, or with `paused` false resumes them. A paused account does
 * not post, warm up or take health readings until it is resumed.
 */
export function pauseRedditAccounts(accountIds: string[], paused: boolean) {
  return pauseFn({ data: { ids: accountIds, paused } })
}

const voiceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1), voiceId: z.string().min(1).nullable() }))
  .handler(async ({ context, data }): Promise<void> =>
    setAccountVoice(context.user.id, data.accountId, data.voiceId)
  )

export function setRedditAccountVoice(accountId: string, voiceId: string | null) {
  return voiceFn({ data: { accountId, voiceId } })
}

const twoFactorFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1), secret: z.string().max(1_000).nullable() }))
  .handler(async ({ context, data }): Promise<void> => {
    if (data.secret === null) await removeTwoFactor(context.user.id, data.accountId)
    else await saveTwoFactor(context.user.id, data.accountId, data.secret)
  })

/** Saves an account's authenticator secret, encrypted, or with null removes it. */
export function setRedditAccountTwoFactor(accountId: string, secret: string | null) {
  return twoFactorFn({ data: { accountId, secret } })
}

const codeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<CurrentCode | null> => {
    const [code] = await currentCodes(context.user.id, { accountIds: [data.accountId] })
    return code ?? null
  })

/** The account's current authenticator code, or null when no secret is saved. */
export function loadRedditAccountCode(accountId: string) {
  return codeFn({ data: { accountId } })
}

const passwordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  // Longer than a password may be, so the refusal comes from the server in words (500 is its limit).
  .inputValidator(z.object({ accountId: z.string().min(1), password: z.string().min(1).max(2000).nullable() }))
  .handler(async ({ context, data }): Promise<void> => {
    if (data.password === null) await removeAccountPassword(context.user.id, data.accountId)
    else await saveAccountPassword(context.user.id, data.accountId, data.password)
  })

/** Saves an account's password, encrypted, or with null removes it (Features/16, Part 7). */
export function setRedditAccountPassword(accountId: string, password: string | null) {
  return passwordFn({ data: { accountId, password } })
}

const showPasswordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<{ password: string }> => ({
    password: await revealAccountPassword(context.user.id, data.accountId),
  }))

/**
 * The stored password, only when the eye beside it is clicked: the account's
 * own, or a YouTube channel's Google email's. No list or page carries it.
 */
export function showRedditAccountPassword(accountId: string) {
  return showPasswordFn({ data: { accountId } })
}

const banScreenFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> => clearBanScreen(context.user.id, data.accountId))

/** Lets an account a ban screen stopped take jobs again. */
export function letRedditAccountRunAgain(accountId: string) {
  return banScreenFn({ data: { accountId } })
}

const importantFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> => markImportant(context.user.id, data.accountId))

/**
 * Marks an account important, for good: it is never marked throwaway again
 * (Tyler, 14 Oct 2026). Only an account on a phone can be marked.
 */
export function markRedditAccountImportant(accountId: string) {
  return importantFn({ data: { accountId } })
}

const moveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.discriminatedUnion("step", [
      z.object({ step: z.literal("start"), accountId: z.string().min(1), phoneId: z.string().min(1) }),
      z.object({ step: z.literal("check"), accountId: z.string().min(1) }),
      z.object({ step: z.literal("cancel"), accountId: z.string().min(1) }),
    ])
  )
  .handler(async ({ context, data }): Promise<void> => {
    if (data.step === "start") return startMoveToPhone(context.user.id, data.accountId, data.phoneId)
    if (data.step === "check") return checkMoveToPhone(context.user.id, data.accountId)
    return cancelMoveToPhone(context.user.id, data.accountId)
  })

/**
 * Moving a throwaway from its browser profile to a phone: start it on a
 * phone, ask the phone who is signed in once the person has signed in by
 * hand, or cancel it. The phone reading the account finishes the move.
 */
export function moveRedditAccountToPhone(
  input: { step: "start"; accountId: string; phoneId: string } | { step: "check" | "cancel"; accountId: string }
) {
  return moveFn({ data: input })
}

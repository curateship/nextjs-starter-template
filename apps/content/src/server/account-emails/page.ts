import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm"

import { linkDomainsFor, MAIL_RECENT_MS } from "@/lib/account-emails/mail"
import { domainOf, isOwnDomain, webInboxOf, YOUNG_EMAIL_MS, type WebInbox } from "@/lib/account-emails/mailbox"
import type { EmailTaskKind } from "@/lib/account-emails/tasks"
import { countsAsBan, retiredReasonWords, type BanKind } from "@/lib/bans/options"
import type { AccountImportance } from "@/lib/social/importance"
import { promoBans } from "@/server/bans/schema"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { promoAccounts, promoJobs, promoProjects } from "@/server/social/schema"

import { accountCountries, accountProxies, domainBans, linkedEmails, otherProxyWords, type EmailLink } from "./emails"
import { promoEmailFolders, promoEmailLabels, promoEmails, promoEmailSignIns, promoEmailTasks, promoMailFindings, promoMailRows } from "./schema"

/**
 * What the Anti Detect dashboard's Emails reads (Emails task, part 1): every
 * email with every account on it, banned and retired ones included, because
 * retired accounts leave every other list and the link to a banned account is
 * the point of this screen.
 */

/** How an account on an email is doing, in the one word its row shows. */
export type EmailAccountState = "in_use" | "stopped" | "banned" | "retired"

export type EmailAccount = {
  id: string
  platform: string
  handle: string
  importance: AccountImportance
  state: EmailAccountState
  /** Why it was retired or stopped, in its own words, or ''. */
  why: string
  project: { id: string; name: string } | null
  profile: { id: string; name: string; proxyId: string | null } | null
  phone: { id: string; name: string; proxyId: string | null } | null
  /** The proxy it goes out through, for the link map (part 19). */
  proxy: { id: string; name: string } | null
  /** The two letters of the country it goes out from, '' when not known (part 17). */
  country: string
  /** Its counted bans that happened on this email (copied onto the ban), by kind. */
  bans: BanKind[]
  lastPostedAt: Date | null
}

export type EmailView = {
  id: string
  address: string
  /** The part after the @. */
  domain: string
  /** On a domain of your own rather than a public provider (part 13). */
  ownDomain: boolean
  /** The web inbox Content can read an emailed code from (part 9), or null. */
  webInbox: WebInbox | null
  createdAt: Date
  /** Under 7 days old (part 15). */
  young: boolean
  disabledAt: Date | null
  recoveryEmail: string
  recoveryPhone: string
  hasPassword: boolean
  hasAuthenticator: boolean
  /** The two letters it was made in, from its first account's proxy, '' until known (part 17). */
  country: string
  folder: { id: string; name: string } | null
  label: { id: string; name: string } | null
  tags: string[]
  accounts: EmailAccount[]
  /** How many accounts a counted ban of each app hit on this email: `{ reddit: 1 }`. */
  bannedOn: Record<string, number>
  /** Bans on this email that were recorded and not counted, such as a locked screen. */
  recorded: number
  /** The newest post by any account on it, or null. */
  lastUsedAt: Date | null
  /** Emails tied to it through its recovery email or phone, both ways, with whether each has a counted ban (part 7). */
  linked: Array<EmailLink & { banned: boolean }>
  /** For an address on a domain of your own: the apps another address on the domain lost an account to (part 13). */
  domainBans: string[]
  /** Accounts on it going out from another country than the email's (part 17). */
  countryWarnings: Array<{ accountId: string; country: string }>
  /** Profiles the mailbox itself was seen open in (part 18). Two or more tie those profiles together. */
  signIns: Array<{ profileId: string; profileName: string; signedIn: boolean; seenAt: Date }>
  /** Where it was made (task 02, part 1), or null for one typed in or made before that. */
  made: { at: Date; profileId: string | null; profileName: string; proxyId: string | null; proxyName: string; proxyIp: string; country: string } | null
  /** Accounts on browser profiles going out through another proxy than the one it was made on (part 9). */
  proxyWarnings: Array<{ accountId: string; words: string }>
  /** The profiles its mailbox can be opened in, the one it was made on first (part 11). */
  mailboxProfiles: Array<{ id: string; name: string }>
  mail: {
    /** The last read that worked, why the last one did not, and whether one is on its way (part 12). */
    readAt: Date | null
    error: string
    reading: boolean
    /** Unread messages in that read (part 15). */
    unread: number
    /** Confirm links that wait for Open, newest first (part 19). */
    links: Array<{
      id: string
      network: string
      sender: string
      /** The only sites the link may open on. The link itself is never kept, so its exact address is not known here. */
      sites: string[]
      words: string
      error: string
      opening: boolean
      at: Date
    }>
    /** Networks a welcome email names and no account on this email is on (part 22). */
    found: Array<{ network: string; at: Date }>
    /** Google's or Microsoft's own warning, while it still counts (part 21). */
    warnedAt: Date | null
  }
}

/** What somebody started for an email in a profile's browser and has not saved or stopped. */
export type UnfinishedEmail = { id: string; kind: EmailTaskKind; provider: WebInbox; profileId: string; emailId: string | null; createdAt: Date }

/**
 * Every one of them, for the profile's and the email's right panels (Polish/19
 * Part 31). A sign-up whose address is saved has nothing left to lose, so it
 * is not among them. No password is read.
 */
async function unfinishedEmails(userId: string, db: CustomShellDb): Promise<UnfinishedEmail[]> {
  return db
    .select({
      id: promoEmailTasks.id,
      kind: promoEmailTasks.kind,
      provider: promoEmailTasks.provider,
      profileId: promoEmailTasks.profileId,
      emailId: promoEmailTasks.emailId,
      createdAt: promoEmailTasks.createdAt,
    })
    .from(promoEmailTasks)
    .where(and(eq(promoEmailTasks.userId, userId), or(ne(promoEmailTasks.kind, "sign_up"), isNull(promoEmailTasks.emailId))))
}

export type EmailsPage = {
  emails: EmailView[]
  folders: Array<{ id: string; name: string }>
  labels: Array<{ id: string; name: string }>
  /** Emails being made or changed in a profile's browser, one per profile at most. */
  unfinished: UnfinishedEmail[]
}

export async function listEmailsPage(userId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<EmailsPage> {
  const [emails, folders, labels, unfinished] = await Promise.all([
    db.select().from(promoEmails).where(eq(promoEmails.userId, userId)).orderBy(asc(promoEmails.address)),
    db.select({ id: promoEmailFolders.id, name: promoEmailFolders.name }).from(promoEmailFolders).where(eq(promoEmailFolders.userId, userId)).orderBy(asc(promoEmailFolders.name)),
    db.select({ id: promoEmailLabels.id, name: promoEmailLabels.name }).from(promoEmailLabels).where(eq(promoEmailLabels.userId, userId)).orderBy(asc(promoEmailLabels.name)),
    unfinishedEmails(userId, db),
  ])
  if (!emails.length) return { emails: [], folders, labels, unfinished }
  const ids = emails.map((email) => email.id)

  const accounts = await db
    .select({
      account: promoAccounts,
      projectName: promoProjects.name,
      profileName: promoProfiles.name,
      profileProxy: promoProfiles.proxyId,
      phoneName: promoPhones.name,
      phoneProxy: promoPhones.proxyId,
      phoneConnection: promoPhones.connection,
    })
    .from(promoAccounts)
    .leftJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.emailId, ids)))
    .orderBy(asc(promoAccounts.createdAt), asc(promoAccounts.id))
  const proxyIds = [...new Set(accounts.flatMap((row) => [row.profileProxy, row.phoneConnection === "wifi" ? row.phoneProxy : null]).filter((id): id is string => Boolean(id)))]
  const [proxies, countries, bans, signIns, linked, domains, throughProxy, unread, findings, reading] = await Promise.all([
    proxyIds.length ? db.select({ id: promoProxies.id, label: promoProxies.label, host: promoProxies.host }).from(promoProxies).where(inArray(promoProxies.id, proxyIds)) : Promise.resolve([]),
    accountCountries(userId, accounts.map((row) => row.account.id), db),
    db
      .select({ emailId: promoBans.emailId, accountId: promoBans.accountId, app: promoBans.app, kind: promoBans.kind, id: promoBans.id })
      .from(promoBans)
      .where(and(eq(promoBans.userId, userId), isNotNull(promoBans.emailId), inArray(promoBans.emailId, ids))),
    db
      .select({ emailId: promoEmailSignIns.emailId, profileId: promoEmailSignIns.profileId, profileName: promoProfiles.name, signedIn: promoEmailSignIns.signedIn, seenAt: promoEmailSignIns.seenAt })
      .from(promoEmailSignIns)
      .innerJoin(promoProfiles, eq(promoProfiles.id, promoEmailSignIns.profileId))
      .where(and(eq(promoEmailSignIns.userId, userId), inArray(promoEmailSignIns.emailId, ids)))
      .orderBy(desc(promoEmailSignIns.seenAt)),
    linkedEmails(userId, emails, db),
    domainBans(userId, emails, db),
    accountProxies(userId, accounts.map((row) => row.account.id), db),
    db
      .select({ emailId: promoMailRows.emailId, count: sql<number>`count(*)::int` })
      .from(promoMailRows)
      .where(and(inArray(promoMailRows.emailId, ids), eq(promoMailRows.unread, true)))
      .groupBy(promoMailRows.emailId),
    db
      .select({ id: promoMailFindings.id, emailId: promoMailFindings.emailId, kind: promoMailFindings.kind, network: promoMailFindings.network, state: promoMailFindings.state, sender: promoMailFindings.senderAddress, words: promoMailFindings.words, error: promoMailFindings.error, at: promoMailFindings.receivedAt })
      .from(promoMailFindings)
      .where(
        and(
          inArray(promoMailFindings.emailId, ids),
          or(
            eq(promoMailFindings.kind, "welcome"),
            and(eq(promoMailFindings.kind, "confirm"), ne(promoMailFindings.state, "done"), gt(promoMailFindings.receivedAt, new Date(now.getTime() - MAIL_RECENT_MS)))
          )
        )
      )
      .orderBy(desc(promoMailFindings.receivedAt)),
    db
      .select({ emailId: sql<string>`${promoJobs.payload}->>'emailId'` })
      .from(promoJobs)
      .where(and(eq(promoJobs.userId, userId), eq(promoJobs.kind, "mail_read"), inArray(promoJobs.status, ["queued", "running"]))),
  ])
  const madeNames = new Set(emails.flatMap((email) => (email.madeProfileId ? [email.madeProfileId] : [])))
  const profileNames = new Map(
    madeNames.size ? (await db.select({ id: promoProfiles.id, name: promoProfiles.name }).from(promoProfiles).where(inArray(promoProfiles.id, [...madeNames]))).map((row) => [row.id, row.name]) : []
  )
  const unreadOf = new Map(unread.map((row) => [row.emailId, row.count]))
  const readingNow = new Set(reading.map((row) => row.emailId))
  const proxyName = new Map(proxies.map((proxy) => [proxy.id, proxy.label || proxy.host]))

  /** Accounts, not rows: one account banned twice on an email is one account lost there. */
  const bannedOn = new Map<string, Record<string, Set<string>>>()
  const recorded = new Map<string, number>()
  const accountBans = new Map<string, BanKind[]>()
  for (const ban of bans) {
    if (!ban.emailId) continue
    if (countsAsBan(ban.kind)) {
      const apps = bannedOn.get(ban.emailId) ?? {}
      ;(apps[ban.app] ??= new Set()).add(ban.accountId ?? ban.id)
      bannedOn.set(ban.emailId, apps)
    } else {
      recorded.set(ban.emailId, (recorded.get(ban.emailId) ?? 0) + 1)
    }
    if (ban.accountId) accountBans.set(`${ban.emailId}:${ban.accountId}`, [...(accountBans.get(`${ban.emailId}:${ban.accountId}`) ?? []), ban.kind])
  }
  const bannedEmails = new Set([...bannedOn.keys()])

  return {
    folders,
    labels,
    unfinished,
    emails: emails.map((email): EmailView => {
      const mine = accounts.filter((row) => row.account.emailId === email.id)
      const views = mine.map(({ account, ...row }): EmailAccount => {
        const kinds = accountBans.get(`${email.id}:${account.id}`) ?? []
        const proxyId = account.profileId ? row.profileProxy : row.phoneConnection === "wifi" ? row.phoneProxy : null
        return {
          id: account.id,
          platform: account.platform,
          handle: account.handle,
          importance: account.importance,
          state: account.retiredAt ? "retired" : kinds.some(countsAsBan) ? "banned" : account.banScreenAt ? "stopped" : "in_use",
          why: account.retiredAt ? retiredReasonWords(account.retiredReason, account.retiredNote) : account.banScreenAt ? account.blockedReason : "",
          project: account.projectId && row.projectName !== null ? { id: account.projectId, name: row.projectName } : null,
          profile: account.profileId && row.profileName !== null ? { id: account.profileId, name: row.profileName, proxyId: row.profileProxy } : null,
          phone: account.phoneId && row.phoneName !== null ? { id: account.phoneId, name: row.phoneName, proxyId: row.phoneProxy } : null,
          proxy: proxyId ? { id: proxyId, name: proxyName.get(proxyId) ?? "A proxy" } : null,
          country: countries.get(account.id) ?? "",
          bans: kinds.filter(countsAsBan),
          lastPostedAt: account.lastPostedAt,
        }
      })
      const mail = findings.filter((row) => row.emailId === email.id)
      const seenOn = signIns.filter((row) => row.emailId === email.id).map(({ emailId: _emailId, ...row }) => row)
      const madeOn = email.madeProfileId ? profileNames.get(email.madeProfileId) : undefined
      const apps = bannedOn.get(email.id) ?? {}
      const lastUsed = views.reduce<Date | null>((newest, view) => (view.lastPostedAt && (!newest || view.lastPostedAt > newest) ? view.lastPostedAt : newest), null)
      return {
        id: email.id,
        address: email.address,
        domain: domainOf(email.address),
        ownDomain: isOwnDomain(email.address),
        webInbox: webInboxOf(email.address),
        createdAt: email.createdAt,
        young: now.getTime() - email.createdAt.getTime() < YOUNG_EMAIL_MS,
        disabledAt: email.disabledAt,
        recoveryEmail: email.recoveryEmail,
        recoveryPhone: email.recoveryPhone,
        hasPassword: Boolean(email.passwordEncrypted),
        hasAuthenticator: Boolean(email.totpSecretEncrypted),
        country: email.country,
        folder: email.folderId ? (folders.find((folder) => folder.id === email.folderId) ?? null) : null,
        label: email.labelId ? (labels.find((label) => label.id === email.labelId) ?? null) : null,
        tags: email.tags,
        accounts: views,
        bannedOn: Object.fromEntries(Object.entries(apps).map(([app, hit]) => [app, hit.size])),
        recorded: recorded.get(email.id) ?? 0,
        lastUsedAt: lastUsed,
        linked: (linked.get(email.id) ?? []).map((link) => ({ ...link, banned: bannedEmails.has(link.id) })),
        domainBans: domains.get(email.id) ?? [],
        countryWarnings: email.country
          ? views.filter((view) => view.country && view.country !== email.country && view.state !== "retired").map((view) => ({ accountId: view.id, country: view.country }))
          : [],
        signIns: seenOn,
        made: email.madeAt
          ? { at: email.madeAt, profileId: email.madeProfileId, profileName: madeOn ?? email.madeProfileName, proxyId: email.madeProxyId, proxyName: email.madeProxyName, proxyIp: email.madeProxyIp, country: email.madeProxyCountry }
          : null,
        proxyWarnings: views.flatMap((view) => {
          const words = view.state === "retired" ? null : otherProxyWords(email, throughProxy.get(view.id))
          return words ? [{ accountId: view.id, words }] : []
        }),
        mailboxProfiles: [
          ...(email.madeProfileId && madeOn ? [{ id: email.madeProfileId, name: madeOn }] : []),
          ...[...seenOn].sort((a, b) => Number(b.signedIn) - Number(a.signedIn)).filter((row) => row.profileId !== email.madeProfileId).map((row) => ({ id: row.profileId, name: row.profileName })),
        ],
        mail: {
          readAt: email.mailReadAt,
          error: email.mailError,
          reading: readingNow.has(email.id),
          unread: unreadOf.get(email.id) ?? 0,
          links: mail.filter((row) => row.kind === "confirm").map(({ id, network, sender, words, error, state, at }) => ({ id, network, sender, sites: linkDomainsFor(network, sender), words, error, opening: state === "opening", at })),
          found: mail
            .filter((row, index) => row.kind === "welcome" && !views.some((view) => view.platform === row.network) && mail.findIndex((other) => other.kind === "welcome" && other.network === row.network) === index)
            .map(({ network, at }) => ({ network, at })),
          warnedAt: email.warnedAt && now.getTime() - email.warnedAt.getTime() < MAIL_RECENT_MS ? email.warnedAt : null,
        },
      }
    }),
  }
}

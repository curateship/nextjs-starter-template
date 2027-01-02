import * as React from "react"
import {
  AudioLinesIcon,
  CakeIcon,
  CircleDotIcon,
  ClockIcon,
  CrownIcon,
  EyeIcon,
  FolderIcon,
  GaugeIcon,
  GlobeIcon,
  KeyRoundIcon,
  MailIcon,
  PauseIcon,
  ScanEyeIcon,
  SmartphoneIcon,
  UsersIcon,
} from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { RecordFrame } from "@/components/crm/record-frame"
import { NumberCard } from "@/components/phone-numbers/number-card"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordTabs } from "@/components/shared/record-tabs"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { AccountHistoryPanel } from "@/components/social/accounts/account-history-panel"
import { KindRows } from "@/components/social/accounts/account-kind"
import { SignInRows } from "@/components/social/accounts/account-sign-in"
import { SourceRows } from "@/components/social/accounts/account-source"
import { accountTone } from "@/components/social/accounts/account-status-badge"
import { AppProfileCard } from "@/components/social/accounts/app-profile-card"
import { BanCard } from "@/components/social/accounts/ban-card"
import { EmailedCodeCard } from "@/components/social/accounts/emailed-code-card"
import { LinkedinAccountCard } from "@/components/social/accounts/linkedin-account-card"
import { RedditHealthLines } from "@/components/social/accounts/reddit-health-card"
import { RedditResultsLines } from "@/components/social/accounts/reddit-results-card"
import { XAccountCard } from "@/components/social/accounts/x-account-card"
import { NetworkIcon } from "@/components/social/network-icon"
import { X_REACH_HINT, xReachWords } from "@/components/social/x/x-words"
import { getEmailsErrorMessage, setEmailOfAccount } from "@/lib/api/account-emails"
import { putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import {
  getRedditAccountsErrorMessage,
  letRedditAccountRunAgain,
  setRedditAccountRunsOn,
  setRedditAccountsStatus,
  setRedditAccountVoice,
  type RedditAccountRow,
  type RedditAccountsPage,
} from "@/lib/api/social/reddit-accounts"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showsNumberCard } from "@/lib/phone-numbers/shows-number"
import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUSES, accountStatusText, missingLine, samePasswordNote, type AccountStatus } from "@/lib/social/account-status"
import { LINKEDIN_SEEN_WORDS } from "@/lib/social/linkedin/options"
import { accountNameWords, handleWords, isNetwork, isPhoneAppNetwork, NETWORK_NAMES } from "@/lib/social/networks"
import { countWords } from "@/lib/social/phone-apps"
import { readRunsOn, runsOnValue } from "@/lib/social/runs-on"
import { accountAgeText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

const NO_PROJECT = "none"
const NO_VOICE = "none"
const APP_DECIDES = "app"

/**
 * "u/name", or "YouTube account" for one not signed in yet, which its sign-in row says: "Not signed in" as a
 * name read as a status beside "Ready" (polish batch 12).
 */
export function accountName(row: RedditAccountRow) {
  return accountNameWords(row.platform, row.handle)
}

/** Why it stands still, or null while it runs. */
export const pausedWords = (paused: RedditAccountRow["paused"]) =>
  paused && { account: "Paused", brake: "Paused by two bans", network: "Network paused", project: "Project paused" }[paused]

/**
 * How it stands in one line, the same in the list and on its record: what
 * paused it, then its status. A paused account whose status was never read
 * says only what paused it (Polish/23 Part 14).
 */
export const standingWords = (row: Pick<RedditAccountRow, "paused" | "status">) =>
  [pausedWords(row.paused), row.paused && !row.status.status ? null : accountStatusText(row.status)].filter(Boolean).join(" · ")

/** How old it is, or how many posts it has where age is not read. Null until it is read. */
function ageLine(row: RedditAccountRow): string | null {
  switch (row.platform) {
    case "reddit":
      return row.redditCreatedAt && accountAgeText(new Date(row.redditCreatedAt))
    case "medium":
      return row.mediumJoinedAt && accountAgeText(new Date(row.mediumJoinedAt))
    case "x":
      return row.x.joinedAt && accountAgeText(new Date(row.x.joinedAt))
    case "linkedin":
      return row.signedInAt && `First seen ${editedWhen(row.signedInAt)}`
    default:
      return row.postCount === null ? null : `${countWords(row.postCount)} ${row.platform === "youtube" ? "videos" : "posts"}`
  }
}

/** What makes the dot after its name orange, each as a sentence. */
function noticesOf(row: RedditAccountRow): string[] {
  if (row.retiredAt) return []
  const out: string[] = []
  if (row.status.warning) out.push(row.status.warning)
  if (row.paused === "brake") out.push("Paused: two bans of its app in a day.")
  if (row.slow) out.push(row.slow)
  if (row.shadowbanned) out.push(row.shadowbanWords || "Shadowbanned: the app's Account status page says its posts are hidden from people who do not follow it.")
  if (row.platform === "x" && (row.x.reach === "hidden" || row.x.reach === "folded") && xReachWords(row.x.reach) !== row.status.warning) out.push(xReachWords(row.x.reach))
  if (row.platform === "linkedin" && row.linkedin.seen === "hidden" && LINKEDIN_SEEN_WORDS.hidden !== row.status.warning) out.push(LINKEDIN_SEEN_WORDS.hidden)
  if (row.linkedin.codeAsked) out.push("Wants the code LinkedIn emailed. Type it in below.")
  const same = samePasswordNote(row.samePassword)
  if (same) out.push(same)
  const missing = missingLine(row.missing)
  if (missing) out.push(`${missing}.`)
  return out
}

/**
 * One account on the Projects dashboard's right panel (Tyler, 12 Nov 2026).
 *
 * - **The dot** after its name has its status's colour, and turns orange with
 *   each thing that needs a look.
 * - **Details** holds its lines, each saving itself, in tabs: General,
 *   Sign-in and History.
 * - **Cards:** what the last check read, a ban, a code the network emailed, the number bought for it,
 *   its app profile and its network's own.
 * - **Footer:** what its row offers, Check now first.
 */
export function AccountRecord({
  row,
  page,
  projects,
  actions,
  onChanged,
}: {
  row: RedditAccountRow
  page: RedditAccountsPage
  projects: { id: string; name: string }[]
  actions: RecordAction[]
  /** Something changed: the list reads again. */
  onChanged: () => Promise<void>
}) {
  const [run, busy] = useAsyncAction(getRedditAccountsErrorMessage)
  // What the last email typed for it warned about (Emails task, parts 7, 13, 15 and 17).
  const [emailWarnings, setEmailWarnings] = React.useState<string[]>([])
  const name = accountName(row)
  const retired = Boolean(row.retiredAt)
  const network = isNetwork(row.platform) ? row.platform : null
  const platform = network ? NETWORK_NAMES[network] : row.platform
  const appNetwork = isPhoneAppNetwork(row.platform) ? row.platform : null
  const reddit = row.platform === "reddit"
  const locked = busy || retired

  const save = (job: () => Promise<unknown>) =>
    void run(async () => {
      await job()
      await onChanged()
    })

  // The account's own profile or phone is not on the free lists, because it
  // holds this account, so it goes back on first.
  const profiles = network ? page.freeProfiles[network] : []
  const phones = network ? page.freePhones[network] : []
  const allProfiles = row.importance === "important" || appNetwork ? [] : row.profile ? [row.profile, ...profiles] : profiles
  const allPhones = row.phone ? [{ ...row.phone, note: "" }, ...phones] : phones
  const runsOn = runsOnValue({ profileId: row.profile?.id ?? null, phoneId: row.phone?.id ?? null })
  const byHand = row.status.byHand && row.status.status
  const age = ageLine(row)
  const followers = reddit ? row.karma : row.followers

  return (
    <RecordFrame
      avatar={network ? <NetworkIcon network={network} /> : <UsersIcon aria-hidden />}
      title={name}
      // "YouTube account" already names its network.
      line={[row.handle ? platform : "", retired ? `Retired ${editedWhen(row.retiredAt!)}, ${row.retiredReason.words.toLowerCase()}` : ""].filter(Boolean).join(" · ") || null}
      status={
        retired
          ? { label: "Retired", dot: STATUS_DOT.quiet }
          : { label: standingWords(row), dot: row.paused ? STATUS_DOT.quiet : STATUS_DOT[accountTone(row.status.status)] }
      }
      hideLabel="Hide the account"
      body={
        <>
          {[...new Set([...noticesOf(row), ...emailWarnings])].map((words) => (
            <RecordNotice key={words}>{words}</RecordNotice>
          ))}
          <RecordDetails
            storageId="content-account-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyMenuRow
                      icon={<CircleDotIcon />}
                      label="Status"
                      value={`${standingWords(row)}${byHand ? ", set by hand" : ""}`}
                      busy={locked}
                      selected={byHand || APP_DECIDES}
                      options={[
                        { value: APP_DECIDES, label: "Let the app decide" },
                        // At risk is worked out on each read from its signs, so it is never set by hand.
                        ...ACCOUNT_STATUSES.filter((status) => status !== "at_risk").map((status) => ({ value: status, label: ACCOUNT_STATUS_LABELS[status] })),
                      ]}
                      onPick={(value) => save(() => setRedditAccountsStatus([row.id], value === APP_DECIDES ? null : (value as AccountStatus)))}
                    />
                    {row.paused ? <PropertyFact icon={<PauseIcon />} label="Why paused" value={{ account: "You paused it", brake: "Two bans of its app in a day", network: "Its network is paused", project: "Its project is paused" }[row.paused]} /> : null}
                    <PropertyMenuRow
                      icon={<FolderIcon />}
                      label="Project"
                      value={row.project?.name ?? "None"}
                      tone={row.project ? "plain" : "empty"}
                      busy={locked}
                      selected={row.project?.id ?? NO_PROJECT}
                      options={[{ value: NO_PROJECT, label: "No project" }, ...projects.map((project) => ({ value: project.id, label: <ProjectChoice projectId={project.id} name={project.name} /> }))]}
                      onPick={(value) => save(() => (value === NO_PROJECT ? takeAccountOutOfProject(row.id) : putAccountInProject(value, row.id)))}
                    />
                    <PropertyMenuRow
                      icon={<AudioLinesIcon />}
                      label="Voice"
                      value={row.voice?.name ?? "None"}
                      tone={row.voice ? "plain" : "empty"}
                      busy={locked}
                      selected={row.voice?.id ?? NO_VOICE}
                      options={[{ value: NO_VOICE, label: "No voice" }, ...page.voices.map((voice) => ({ value: voice.id, label: voice.name }))]}
                      onPick={(value) => save(() => setRedditAccountVoice(row.id, value === NO_VOICE ? null : value))}
                    />
                    <PropertyMenuRow
                      icon={<SmartphoneIcon />}
                      label="Runs on"
                      value={row.profile?.name ?? row.phone?.name ?? "Nowhere"}
                      tone={row.profile || row.phone ? "plain" : "wrong"}
                      busy={locked}
                      selected={runsOn}
                      empty="Every profile and phone already holds an account of this network."
                      options={[
                        ...allProfiles.map((profile) => ({ value: `profile:${profile.id}`, label: profile.name })),
                        ...allPhones.map((phone) => ({ value: `phone:${phone.id}`, label: `Phone: ${phone.name}${phone.note ? ` (${phone.note})` : ""}` })),
                      ]}
                      onPick={(value) => save(() => setRedditAccountRunsOn(row.id, readRunsOn(value)))}
                      tip={`Sign-ins don't move with it, so after a move sign in to ${platform} again in the new place. A phone it leaves needs wiping before another account goes on.`}
                    />
                    <KindRows account={row} phones={phones} onChanged={onChanged} />
                    <SourceRows accountId={row.id} source={row.source} onSaved={onChanged} />
                  </PropertyRows>
                ),
              },
              {
                key: "sign-in",
                name: "Sign-in",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow
                      icon={<MailIcon />}
                      label="Email"
                      value={row.email?.address ?? ""}
                      placeholder="name@example.com"
                      onCommit={(text) =>
                        void setEmailOfAccount(row.id, text)
                          .then(({ warnings }) => {
                            setEmailWarnings(warnings)
                            return onChanged()
                          })
                          .catch((error: unknown) => showErrorToast(getEmailsErrorMessage(error)))
                      }
                    />
                    <SignInRows account={row} onChanged={onChanged} />
                  </PropertyRows>
                ),
              },
              { key: "history", name: "History", lines: <AccountHistoryPanel accountId={row.id} /> },
            ]}
          />
          {/* What the network says of it is one block. A Reddit account's has a tab each for its last read,
              how a stranger sees it and how its comments did. Any other network's is Last read alone. */}
          <RecordTabs
            icon={<ScanEyeIcon />}
            storageId="content-account-last-read"
            title={reddit ? "On Reddit" : "Last read"}
            tabs={[
              {
                key: "last-read",
                name: "Last read",
                lines: (
                  <>
                    <PropertyRows>
                      {row.platform === "youtube" ? (
                        <PropertyFact icon={<KeyRoundIcon />} label="Signed in" value={row.handle ? handleWords("youtube", row.handle) : "Not yet"} tone={row.handle ? "plain" : "empty"} />
                      ) : null}
                    <PropertyFact
                      icon={<CakeIcon />}
                      label={row.platform === "linkedin" ? "Signed in" : ["reddit", "medium", "x"].includes(row.platform) ? "Age" : "On the network"}
                      value={age ?? "Not read yet"}
                      tone={age ? "plain" : "empty"}
                    />
                    <PropertyFact
                      icon={<UsersIcon />}
                      label={reddit ? "Karma" : row.platform === "youtube" ? "Subscribers" : "Followers"}
                      value={followers === null ? "Not read yet" : reddit ? followers.toLocaleString() : countWords(followers)}
                      tone={followers === null ? "empty" : "plain"}
                    />
                    <PropertyFact
                      icon={<ClockIcon />}
                      label={reddit ? "Last comment" : row.platform === "medium" ? "Last writing" : row.platform === "youtube" ? "Last upload" : "Last post"}
                      value={row.lastPostedAt ? <PropertyDate value={row.lastPostedAt} /> : "Never"}
                      tone={row.lastPostedAt ? "plain" : "empty"}
                    />
                    {row.shadowbanned === null ? null : (
                      <PropertyFact icon={<EyeIcon />} label="Shadowbanned" value={row.shadowbanned ? "Yes" : "No"} tone={row.shadowbanned ? "wrong" : "plain"} />
                    )}
                    {row.platform === "x" && row.x.reach ? <PropertyFact icon={<GaugeIcon />} label="Reach" value={xReachWords(row.x.reach)} tip={X_REACH_HINT} /> : null}
                    {row.platform === "linkedin" && row.linkedin.seen ? (
                      <PropertyFact
                        icon={<GaugeIcon />}
                        label="Comments"
                        value={LINKEDIN_SEEN_WORDS[row.linkedin.seen]}
                        tip="Content's best guess from its weekly look for the account's latest comments, as a stranger sees them. LinkedIn never says."
                      />
                    ) : null}
                    {row.platform === "linkedin" && row.linkedin.premium ? <PropertyFact icon={<CrownIcon />} label="Premium" value="Yes" /> : null}
                    <PropertyFact icon={<GlobeIcon />} label="Goes out through" {...wayOut(row)} />
                    </PropertyRows>
                    {row.platform === "youtube" && !row.handle ? (
                      <DetailNote>
                        {row.profile
                          ? `Sign in to YouTube in its browser profile, ${row.profile.name}, then click Check now.`
                          : "Pick a browser profile under Runs on, sign in to YouTube there, then click Check now."}
                      </DetailNote>
                    ) : null}
                  </>
                ),
              },
              reddit ? { key: "health", name: "How Reddit sees it", lines: <RedditHealthLines account={row} /> } : null,
              reddit && row.results ? { key: "comments", name: "Its comments", count: row.results.sent || undefined, lines: <RedditResultsLines account={row} /> } : null,
            ]}
          />
          {row.banScreen ? (
            <BanCard
              ban={
                row.ban
                  ? { ...row.ban, words: row.banScreen.words }
                  : // Stopped before bans were recorded: the screen's words, with no record behind them.
                    { id: "", kind: "suspended", at: row.banScreen.at, words: row.banScreen.words, hasPicture: false, appealedAt: null, appealNote: "", appealAnswer: "" }
              }
              accountName={name}
              stopped
              cleanUpHeldBack={row.ban?.cleanUpHeldBack ?? ""}
              phoneId={row.phone?.id ?? null}
              accountId={row.id}
              onRunAgain={async () => {
                await run(async () => {
                  await letRedditAccountRunAgain(row.id)
                  await onChanged()
                })
              }}
              onChanged={onChanged}
              onCleanedUp={onChanged}
            />
          ) : null}
          {/* A code the network emailed, while it can still be typed (Emails task 02, part 17). */}
          <EmailedCodeCard key={`code-${row.id}`} accountId={row.id} />
          {showsNumberCard(row) ? <NumberCard key={row.id} row={row} /> : null}
          {appNetwork ? <AppProfileCard accountId={row.id} network={appNetwork} /> : null}
          {row.platform === "x" ? <XAccountCard account={row} onChanged={onChanged} /> : null}
          {row.platform === "linkedin" ? <LinkedinAccountCard account={row} onChanged={onChanged} /> : null}
        </>
      }
      footer={<RecordFooter kind="content-account" defaults={["check", "back"]} label="More for this account" actions={actions} />}
    />
  )
}

/** What it goes online through: its proxy with the last check, its phone's own SIM, or the house's Wi-Fi. */
function wayOut(row: RedditAccountRow): { value: React.ReactNode; tone?: "empty" } {
  if (!row.profile && !row.phone) return { value: "None", tone: "empty" }
  if (row.phone?.connection === "sim") return { value: row.phone.simCarrier || "Its own SIM" }
  if (!row.proxy) return { value: row.phone ? "House Wi-Fi" : "No proxy" }
  return {
    value: (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{row.proxy.label || "A proxy with no name"}</span>
        <ProxyTestBadge result={row.proxy.lastTestResult} compact />
      </span>
    ),
  }
}

import * as React from "react"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  HandHelpingIcon,
  KeyRoundIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  UserRoundIcon,
} from "lucide-react"

import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { AccountHistoryPanel } from "@/components/social/accounts/account-history-panel"
import { AccountSourceCard } from "@/components/social/accounts/account-source"
import { AccountStatusBadge } from "@/components/social/accounts/account-status-badge"
import { AccountStatusLines } from "@/components/social/accounts/account-status-lines"
import { AppProfileCard } from "@/components/social/accounts/app-profile-card"
import { BanCard } from "@/components/social/accounts/ban-card"
import { ImportanceCard } from "@/components/social/accounts/importance-card"
import { LinkedinAccountCard } from "@/components/social/accounts/linkedin-account-card"
import { RedditResultsCard } from "@/components/social/accounts/reddit-results-card"
import { YoutubeAccountCard } from "@/components/social/accounts/youtube-account-card"
import { PasswordCard } from "@/components/social/accounts/password-card"
import { TwoFactorCard } from "@/components/social/accounts/two-factor-card"
import { XAccountCard } from "@/components/social/accounts/x-account-card"
import { MediumSignInButton } from "@/components/social/medium/medium-sign-in-button"
import { NumberCard } from "@/components/phone-numbers/number-card"
import { Button } from "@/components/ui/button"
import { getEmailsErrorMessage, setEmailOfAccount } from "@/lib/api/account-emails"
import { putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import {
  checkRedditAccounts,
  getRedditAccountsErrorMessage,
  letRedditAccountRunAgain,
  pauseRedditAccounts,
  setRedditAccountRunsOn,
  setRedditAccountsStatus,
  setRedditAccountVoice,
  type RedditAccountRow,
  type RedditAccountsPage,
} from "@/lib/api/social/reddit-accounts"
import { actOnXAccount, getXErrorMessage } from "@/lib/api/social/x"
import { formatTimeAgo } from "@/lib/format/format-time"
import { ACCOUNT_STATUSES, ACCOUNT_STATUS_LABELS, type AccountStatus } from "@/lib/social/account-status"
import { accountNameWords, isNetwork, isPhoneAppNetwork, NETWORK_NAMES } from "@/lib/social/networks"
import { countWords } from "@/lib/social/phone-apps"
import { readRunsOn, runsOnValue } from "@/lib/social/runs-on"
import { EmailedCodeCard } from "@/components/social/accounts/emailed-code-card"
import { showsNumberCard } from "@/lib/phone-numbers/shows-number"
import { accountAgeText, postedDateText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { ProjectChoice } from "@/components/content-app/record-picture"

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

function platformName(platform: string) {
  return isNetwork(platform) ? NETWORK_NAMES[platform] : platform
}

/** How old it is, or how many posts it has where age is not read. */
function ageLine(row: RedditAccountRow) {
  switch (row.platform) {
    case "reddit":
      return row.redditCreatedAt ? accountAgeText(new Date(row.redditCreatedAt)) : "Not read yet"
    case "medium":
      return row.mediumJoinedAt ? `${accountAgeText(new Date(row.mediumJoinedAt))} on Medium` : "Not read yet"
    case "x":
      return row.x.joinedAt ? `${accountAgeText(new Date(row.x.joinedAt))} on X` : "Not read yet"
    case "linkedin":
      return row.signedInAt ? `First seen signed in ${formatTimeAgo(row.signedInAt).toLowerCase()}` : "Not seen signed in yet"
    case "youtube":
      return row.postCount === null ? "Videos not read yet" : `${countWords(row.postCount)} videos`
    default:
      return row.postCount === null ? "Posts not read yet" : `${countWords(row.postCount)} posts`
  }
}

/**
 * One account on the Projects dashboard's right panel (Tyler, 12 Nov 2026),
 * in place of its old settings window.
 *
 * - **Header:** its name and platform, the line its status says, Medium's
 *   sign-in key, and the ⋮.
 * - **The ⋮:** General is Project, Voice, Runs on, Email (Emails task) and
 *   Status as rows that save on a pick; then Check now, Send sign-in code, Help-only posts,
 *   Pause or Resume, and Retire or Bring back in red. Setup is important or
 *   throwaway (with Move to a phone), its password, its two-factor code and
 *   where it came from.
 * - **Body:** its status with every line it adds, what was last read of it,
 *   then a ban, its app profile, and X's and LinkedIn's own cards. Its
 *   history is last.
 * - **Footer:** its status, with the amber line of what it is missing or who
 *   shares its password, and Check now.
 */
export function AccountRecord({
  row,
  page,
  projects,
  onChanged,
  onHelp,
  onRetire,
  onBringBack,
}: {
  row: RedditAccountRow
  page: RedditAccountsPage
  projects: { id: string; name: string }[]
  /** Something changed: the list reads again. */
  onChanged: () => Promise<void>
  onHelp: () => void
  onRetire: () => void
  onBringBack: () => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  // What the last email typed for it warned about, shown under its Email line (Emails task, parts 7, 13, 15 and 17).
  const [emailWarnings, setEmailWarnings] = React.useState<string[]>([])
  const name = accountName(row)
  const retired = Boolean(row.retiredAt)
  const network = isNetwork(row.platform) ? row.platform : null
  const appNetwork = isPhoneAppNetwork(row.platform) ? row.platform : null
  const reddit = row.platform === "reddit"

  async function act(work: () => Promise<unknown>, describe = getRedditAccountsErrorMessage) {
    setBusy(true)
    try {
      await work()
      await onChanged()
    } catch (error) {
      showErrorToast(describe(error))
    } finally {
      setBusy(false)
    }
  }
  const close = (work: () => void) => () => {
    setMenuOpen(false)
    work()
  }

  // The account's own profile or phone is not on the free lists, because it
  // holds this account, so it goes back on first.
  const profiles = network ? page.freeProfiles[network] : []
  const phones = network ? page.freePhones[network] : []
  const allProfiles = row.importance === "important" || appNetwork ? [] : row.profile ? [row.profile, ...profiles] : profiles
  const allPhones = row.phone ? [{ ...row.phone, note: "" }, ...phones] : phones
  const runsOn = runsOnValue({ profileId: row.profile?.id ?? null, phoneId: row.phone?.id ?? null })
  const runsOnName = row.profile?.name ?? (row.phone ? `Phone: ${row.phone.name}` : "Nowhere")
  const statusPick = row.status.byHand && row.status.status ? row.status.status : APP_DECIDES

  const karma = reddit
    ? row.karma === null
      ? "Not read yet"
      : `${row.karma} karma`
    : row.followers === null
      ? "Not read yet"
      : `${countWords(row.followers)} ${row.platform === "youtube" ? "subscribers" : "followers"}`
  const lastWord = reddit ? "Last comment" : row.platform === "medium" ? "Last response or article" : row.platform === "youtube" ? "Last upload" : "Last post"

  const general = (
    <RecordMenuBody>
      <PickGroup title="Account">
        <PickMenuRow
          label="Project"
          value={row.project?.name ?? "None"}
          empty={!row.project}
          disabled={busy || retired}
          selected={row.project?.id ?? NO_PROJECT}
          options={[{ value: NO_PROJECT, label: "No project" }, ...projects.map((project) => ({ value: project.id, label: <ProjectChoice projectId={project.id} name={project.name} /> }))]}
          onPick={(value) =>
            void act(() => (value === NO_PROJECT ? takeAccountOutOfProject(row.id) : putAccountInProject(value, row.id)))
          }
        />
        <PickMenuRow
          label="Voice"
          value={row.voice?.name ?? "None"}
          empty={!row.voice}
          disabled={busy || retired}
          selected={row.voice?.id ?? NO_VOICE}
          options={[{ value: NO_VOICE, label: "No voice" }, ...page.voices.map((voice) => ({ value: voice.id, label: voice.name }))]}
          onPick={(value) => void act(() => setRedditAccountVoice(row.id, value === NO_VOICE ? null : value))}
        />
        <PickMenuRow
          label="Runs on"
          value={runsOnName}
          empty={!row.profile && !row.phone}
          disabled={busy || retired}
          selected={runsOn}
          options={[
            ...allProfiles.map((profile) => ({ value: `profile:${profile.id}`, label: profile.name })),
            ...allPhones.map((phone) => ({
              value: `phone:${phone.id}`,
              label: `Phone: ${phone.name}${phone.note ? ` (${phone.note})` : ""}`,
            })),
          ]}
          onPick={(value) => {
            if (value !== runsOn) void act(() => setRedditAccountRunsOn(row.id, readRunsOn(value)))
          }}
        />
        <TextPickRow
          id={`account-email-${row.id}`}
          label="Email"
          value={row.email?.address ?? ""}
          shown={row.email?.address ?? ""}
          placeholder="name@example.com"
          onSave={async (text) => {
            try {
              const { warnings } = await setEmailOfAccount(row.id, text)
              setEmailWarnings(warnings)
              await onChanged()
              return true
            } catch (error) {
              showErrorToast(getEmailsErrorMessage(error))
              return false
            }
          }}
        />
        <PickMenuRow
          label="Status"
          value={row.status.byHand && row.status.status ? ACCOUNT_STATUS_LABELS[row.status.status] : "Let the app decide"}
          disabled={busy || retired}
          selected={statusPick}
          options={[
            { value: APP_DECIDES, label: "Let the app decide" },
            // At risk is worked out on each read from its signs, so it is never set by hand.
            ...ACCOUNT_STATUSES.filter((status) => status !== "at_risk").map((status) => ({
              value: status,
              label: ACCOUNT_STATUS_LABELS[status],
            })),
          ]}
          onPick={(value) =>
            void act(() => setRedditAccountsStatus([row.id], value === APP_DECIDES ? null : (value as AccountStatus)))
          }
        />
      </PickGroup>
      {emailWarnings.length ? (
        <ul className="grid gap-1 px-0.5" aria-label="About its email">
          {emailWarnings.map((warning) => (
            <li key={warning} className="text-sm text-amber-600 dark:text-amber-400">
              {warning}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="px-0.5 text-xs text-muted-foreground">
        Sign-ins do not move with it, so after a move sign in to {platformName(row.platform)} again in the new place. A
        phone it leaves needs wiping before another account goes on.
      </p>
      <RecordMenuActions>
        {retired ? null : (
          <>
            <MenuAction icon={<RefreshCwIcon className="size-4" />} disabled={busy} onClick={close(() => void act(() => checkRedditAccounts([row.id])))}>
              Check now
            </MenuAction>
            {row.platform === "x" && row.profile && row.twoFactor ? (
              <MenuAction
                icon={<KeyRoundIcon className="size-4" />}
                disabled={busy}
                onClick={close(() => void act(() => actOnXAccount(row.id, "code"), getXErrorMessage))}
              >
                Send X&apos;s sign-in code
              </MenuAction>
            ) : null}
            {reddit ? (
              <MenuAction icon={<HandHelpingIcon className="size-4" />} onClick={close(onHelp)}>
                Help-only posts
              </MenuAction>
            ) : null}
            <MenuAction
              icon={row.paused === "account" ? <PlayIcon className="size-4" /> : <PauseIcon className="size-4" />}
              disabled={busy}
              onClick={close(() => void act(() => pauseRedditAccounts([row.id], row.paused !== "account")))}
            >
              {row.paused === "account" ? "Resume" : "Pause"}
            </MenuAction>
          </>
        )}
        {retired ? (
          <MenuAction icon={<ArchiveRestoreIcon className="size-4" />} disabled={busy} onClick={close(onBringBack)}>
            Bring back
          </MenuAction>
        ) : (
          <MenuAction destructive icon={<ArchiveIcon className="size-4" />} disabled={busy} onClick={close(onRetire)}>
            Retire
          </MenuAction>
        )}
      </RecordMenuActions>
    </RecordMenuBody>
  )

  return (
    <RecordFrame
      avatar={<UserRoundIcon aria-hidden />}
      title={`${name} · ${platformName(row.platform)}`}
      line={retired ? `Retired ${formatTimeAgo(row.retiredAt!).toLowerCase()} · ${row.retiredReason.words}` : row.project?.name ?? "No project"}
      hideLabel="Hide the account"
      actions={
        <>
          {row.platform === "medium" && row.profile && !retired ? <MediumSignInButton accountId={row.id} name={name} /> : null}
          <TabbedMenu
            label="Account menu"
            align="end"
            width="20.4rem"
            open={menuOpen}
            onOpenChange={setMenuOpen}
            tabs={[
              { value: "general", label: "General", content: general },
              // Throwaway or important, the two-factor secret and where it came from, out of the panel's body
              // (Tyler, 26 Nov 2026: "all these goes into the 3 dot dropdown top right").
              {
                value: "setup",
                label: "Setup",
                content: (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-2 pb-2">
                    <ImportanceCard account={row} phones={phones} onChanged={onChanged} />
                    <PasswordCard account={row} onChanged={onChanged} />
                    <TwoFactorCard accountId={row.id} saved={row.twoFactor} onChanged={onChanged} />
                    <AccountSourceCard accountId={row.id} initial={row.source} onSaved={onChanged} />
                  </div>
                ),
              },
              // Its history, out of the panel's body (Tyler, 1 Dec 2026: "all these should be in the 3 dot dropdown").
              {
                value: "history",
                label: "History",
                content: (
                  // Last read first, then what happened to it (Tyler, 1 Dec 2026: "last read should merge to
                  // history", after it sat in General). Runs on and Email are General's rows, so they are not said here.
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-2 pb-2">
                    <PickGroup title="Last read">
                      <Fact label={reddit ? "Age" : "On the network"} value={ageLine(row)} />
                      <Fact label={reddit ? "Karma" : "Followers"} value={karma} />
                      <Fact label={lastWord} value={row.lastPostedAt ? postedDateText(new Date(row.lastPostedAt)) : "Never"} />
                      <Fact
                        label="Goes online through"
                        value={
                          !row.profile && !row.phone ? (
                            "None"
                          ) : row.phone?.connection === "sim" ? (
                            row.phone.simCarrier || "Its own SIM"
                          ) : row.proxy ? (
                            <span className="flex items-center gap-2">
                              <span className="truncate">{row.proxy.label || "A proxy with no name"}</span>
                              <ProxyTestBadge result={row.proxy.lastTestResult} compact />
                            </span>
                          ) : row.phone ? (
                            "House Wi-Fi"
                          ) : (
                            "No proxy"
                          )
                        }
                      />
                    </PickGroup>
                    <section className="grid gap-2" aria-label="History">
                      <h3 className="px-0.5 text-sm font-medium text-muted-foreground">History</h3>
                      <AccountHistoryPanel accountId={row.id} />
                    </section>
                  </div>
                ),
              },
            ]}
          />
        </>
      }
      body={
        // The cards sit one under the next with no space between, as on every right panel.
        <div className="grid grid-cols-[minmax(0,1fr)]">
          {/* What the status leaves out, one line each. The status itself is said once, at the panel's foot. */}
          <AccountStatusLines row={row} banCardShown={Boolean(row.banScreen)} className="py-3.75" />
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
              onRunAgain={() => act(() => letRedditAccountRunAgain(row.id))}
              onChanged={onChanged}
              onCleanedUp={onChanged}
            />
          ) : null}
          {appNetwork ? <AppProfileCard accountId={row.id} network={appNetwork} /> : null}
          {row.platform === "x" ? <XAccountCard account={row} onChanged={onChanged} /> : null}
          {row.platform === "linkedin" ? <LinkedinAccountCard account={row} onChanged={onChanged} /> : null}
          {row.platform === "youtube" ? <YoutubeAccountCard account={row} /> : null}
          {row.platform === "reddit" ? <RedditResultsCard account={row} /> : null}
          {/* Numbers task, part 3: the Get a number box, for a throwaway on a profile or a Wi-Fi phone. */}
          {/* Emails task 02, part 17: a code the network emailed, while it can still be typed. */}
          <EmailedCodeCard key={`code-${row.id}`} accountId={row.id} />
          {showsNumberCard(row) ? <NumberCard key={row.id} row={row} /> : null}
        </div>
      }
      footer={
        <>
          <FooterState>
            <AccountStatusBadge view={row.status} line={row.detailsLine} />
          </FooterState>
          {retired ? (
            <Button type="button" variant="outline" disabled={busy} onClick={onBringBack}>
              <ArchiveRestoreIcon />
              Bring back
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void act(() => checkRedditAccounts([row.id]))}>
              {busy ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
              Check now
            </Button>
          )}
        </>
      }
    />
  )
}

/**
 * One fact of the account: its label whole, its value beside it against the right edge, or under it from the
 * left and in full when the panel has no room for both. Both used to be cut at once ("On ... / Videos not r...",
 * polish batch 9, 30 Nov 2026). It wraps as the other panels' rows do (`DetailRow`).
 */
function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="max-w-full min-w-0 [overflow-wrap:anywhere]">{value}</span>
    </div>
  )
}

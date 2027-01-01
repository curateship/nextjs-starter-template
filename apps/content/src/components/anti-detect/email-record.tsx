import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  BanIcon,
  CalendarIcon,
  FolderIcon,
  GlobeIcon,
  InboxIcon,
  KeyRoundIcon,
  MailIcon,
  MapPinIcon,
  MonitorIcon,
  PhoneIcon,
  SmartphoneIcon,
  TagIcon,
  TagsIcon,
  TimerIcon,
  UsersIcon,
  WaypointsIcon,
} from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { editedWhen } from "@/lib/content-app/edited-when"
import { EmailLinkMap } from "@/components/anti-detect/email-link-map"
import { UnfinishedEmailLine } from "@/components/anti-detect/unfinished-email"
import { EmailMailCards } from "@/components/anti-detect/email-mail-cards"
import { SecretRow } from "@/components/content-app/secret-row"
import { AuthenticatorCode, StoredPassword } from "@/components/content-app/stored-secret"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordTabs } from "@/components/shared/record-tabs"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NetworkIcon } from "@/components/social/network-icon"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { countryName } from "@/lib/account-emails/mailbox"
import { ACCOUNT_STATE_LABELS, EMAIL_EVENT_WORDS, emailStatus } from "@/lib/account-emails/words"
import {
  getEmailsErrorMessage,
  loadEmailCode,
  loadEmailHistory,
  saveEmail,
  showEmailPassword,
  type EmailAccount,
  type EmailEvent,
  type EmailsPage,
  type EmailView,
} from "@/lib/api/account-emails"
import { appName, bannedOnWords } from "@/lib/bans/options"
import { formatDateTime } from "@/lib/format/format-time"
import { handleWords, isNetwork } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NO_GROUP = "none"

/**
 * One email on the right of the Anti Detect dashboard's Emails, in the shared
 * record (`RecordFrame`).
 *
 * - **The dot** after the address says how the email stands, and turns orange
 *   with every warning about it: a mailbox at risk, a banned email it is
 *   linked to, a country that doesn't match.
 * - **Details** holds its lines, each saving itself, in three tabs: General
 *   with its recovery and, for one made here, where it was made, then Sign-in
 *   and History. A stored password is shown by the eye in its own line.
 * - **Mailbox** has the links and accounts found in it (`EmailMailCards`).
 * - **Used by** is one block with four tabs: Accounts, the Emails linked to
 *   it, the profiles it is Signed in on, and the Map of them all.
 * - **Footer:** what its row offers, Show inbox first.
 */
export function EmailRecord({
  email,
  page,
  actions,
  onShowInbox,
  onOpenMailbox,
  onShowBrowser,
  onChanged,
}: {
  email: EmailView
  page: EmailsPage
  actions: RecordAction[]
  onShowInbox: () => void
  onOpenMailbox: (profileId?: string) => Promise<void>
  /** Shows a profile's browser, where work on this email was left. */
  onShowBrowser: (profileId: string) => void
  onChanged: () => Promise<void>
}) {
  const [mapOpen, setMapOpen] = React.useState(false)
  const banned = bannedOnWords(email.bannedOn)
  const unfinished = page.unfinished.find((work) => work.emailId === email.id)

  async function save(patch: Parameters<typeof saveEmail>[1]): Promise<boolean> {
    try {
      await saveEmail(email.id, patch)
      await onChanged()
      return true
    } catch (failure) {
      showErrorToast(getEmailsErrorMessage(failure))
      return false
    }
  }

  const warnings: string[] = []
  if (email.disabledAt) warnings.push(`Marked disabled ${editedWhen(email.disabledAt)}. It takes no new account, and every account on it waits for Let it run again.`)
  if (email.mail.warnedAt) {
    warnings.push(`At risk: ${email.webInbox === "outlook" ? "Microsoft" : "Google"} sent a warning about this mailbox (${editedWhen(email.mail.warnedAt)}). Nothing was stopped.`)
  }
  if (email.young) warnings.push("Young: under 7 days old. New emails are watched more closely.")
  for (const link of email.linked.filter((one) => one.banned)) warnings.push(`Linked to a banned email, ${link.address}, through its ${link.through}.`)
  if (email.domainBans.length) {
    warnings.push(`The domain ${email.domain} has ${email.domainBans.map((app) => `a ${appName(app)}`).join(" and ")} ban on another address.`)
  }
  for (const warning of email.countryWarnings) {
    const account = email.accounts.find((one) => one.id === warning.accountId)
    warnings.push(
      `Email made in ${countryName(email.country)}, ${account ? accountWords(account) : "an account"} goes out from ${countryName(warning.country)}.`
    )
  }
  for (const warning of email.proxyWarnings) {
    const account = email.accounts.find((one) => one.id === warning.accountId)
    warnings.push(account ? `${accountWords(account)}: ${warning.words}` : warning.words)
  }
  if (email.signIns.length >= 2) warnings.push(`Signed in on ${email.signIns.length} browser profiles. Those profiles are linked through this mailbox.`)

  if (banned) warnings.push(`Banned on ${banned}. A new account of an app it was banned on is refused on this email. Every other account on it went at half pace for 2 days after each ban.`)
  const status = emailStatus(email)

  return (
    <>
      <RecordFrame
        avatar={<MailIcon aria-hidden />}
        title={email.address}
        line={email.accounts.length ? `${email.accounts.length} ${email.accounts.length === 1 ? "account" : "accounts"}` : "No account on it"}
        status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
        hideLabel="Hide the email"
        body={
          <>
            {warnings.map((warning) => (
              <RecordNotice key={warning}>{warning}</RecordNotice>
            ))}
            <RecordDetails
              storageId="anti-detect-email-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PropertyTextRow icon={<MailIcon />} label="Address" value={email.address} onCommit={(address) => void save({ address })} />
                      <PropertyFact icon={<BanIcon />} label="Banned on" value={banned || "None"} tone={banned ? "plain" : "empty"} />
                      {email.recorded ? <PropertyFact icon={<BanIcon />} label="Not counted" value={`${email.recorded} ${email.recorded === 1 ? "ban" : "bans"}`} tip="Bans recorded on it that count against nothing." /> : null}
                      <PropertyMenuRow
                        icon={<FolderIcon />}
                        label="Folder"
                        value={email.folder?.name ?? "None"}
                        tone={email.folder ? "plain" : "empty"}
                        selected={email.folder?.id ?? NO_GROUP}
                        options={[{ value: NO_GROUP, label: "No folder" }, ...page.folders.map((folder) => ({ value: folder.id, label: folder.name }))]}
                        onPick={(value) => void save({ folderId: value === NO_GROUP ? null : value })}
                      />
                      <PropertyMenuRow
                        icon={<TagIcon />}
                        label="Label"
                        value={email.label?.name ?? "None"}
                        tone={email.label ? "plain" : "empty"}
                        selected={email.label?.id ?? NO_GROUP}
                        options={[{ value: NO_GROUP, label: "No label" }, ...page.labels.map((label) => ({ value: label.id, label: label.name }))]}
                        onPick={(value) => void save({ labelId: value === NO_GROUP ? null : value })}
                      />
                      <PropertyTextRow
                        icon={<TagsIcon />}
                        label="Tags"
                        value={email.tags.join(", ")}
                        placeholder="aged, spare"
                        onCommit={(text) => void save({ tags: text.split(",").map((tag) => tag.trim()).filter(Boolean) })}
                      />
                      <PropertyFact icon={<CalendarIcon />} label="Added" value={listTimeText(email.createdAt)} />
                      <PropertyTextRow icon={<MailIcon />} label="Recovery email" value={email.recoveryEmail} placeholder="name@example.com" onCommit={(recoveryEmail) => void save({ recoveryEmail })} />
                      <PropertyTextRow icon={<PhoneIcon />} label="Recovery phone" value={email.recoveryPhone} placeholder="+1 415 555 0100" onCommit={(recoveryPhone) => void save({ recoveryPhone })} />
                      {/* Only an email made here has these two. */}
                      {email.made ? (
                        <>
                          <PropertyFact
                            icon={<MonitorIcon />}
                            label="Made in profile"
                            value={
                              email.made.profileId ? (
                                <Link to="/admin/anti-detect" search={{ section: "profiles", open: email.made.profileId }} className="hover:underline">
                                  {email.made.profileName}
                                </Link>
                              ) : (
                                email.made.profileName
                              )
                            }
                          />
                          <PropertyFact icon={<GlobeIcon />} label="Made on proxy" value={[email.made.proxyName, email.made.proxyIp].filter(Boolean).join(", ") || "None"} />
                        </>
                      ) : null}
                      <MadeIn email={email} />
                    </PropertyRows>
                  ),
                },
                {
                  key: "sign-in",
                  name: "Sign-in",
                  lines: (
                    <>
                      <PropertyRows>
                        <SecretRow icon={<KeyRoundIcon />} label="Password" stored={email.hasPassword} onSave={(password) => save({ password })}>
                          <StoredPassword read={() => showEmailPassword(email.id)} describeError={getEmailsErrorMessage} />
                        </SecretRow>
                        <SecretRow
                          icon={<SmartphoneIcon />}
                          label="Authenticator"
                          stored={email.hasAuthenticator}
                          placeholder="The secret letters, or the otpauth:// link"
                          onSave={(totpSecret) => save({ totpSecret })}
                        />
                        {email.hasAuthenticator ? <PropertyFact icon={<TimerIcon />} label="Code" value={<AuthenticatorCode id={email.id} read={loadEmailCode} describeError={getEmailsErrorMessage} />} /> : null}
                        <PropertyFact
                          icon={<InboxIcon />}
                          label="Inbox reader"
                          value={email.webInbox ? (email.webInbox === "gmail" ? "Reads Gmail" : "Reads Outlook") : "Not for this provider"}
                          tone={email.webInbox ? "plain" : "empty"}
                          tip={email.webInbox ? "Once a day, for codes, confirm links, ban emails and warnings." : "Only Gmail and Outlook are read."}
                        />
                      </PropertyRows>
                      {unfinished ? <UnfinishedEmailLine work={unfinished} onShowBrowser={() => onShowBrowser(unfinished.profileId)} /> : null}
                    </>
                  ),
                },
                { key: "history", name: "History", lines: <EmailHistory emailId={email.id} /> },
              ]}
            />
            <EmailMailCards email={email} onShowInbox={onShowInbox} onOpenMailbox={onOpenMailbox} onChanged={onChanged} />
            <RecordTabs
              icon={<UsersIcon />}
              storageId="promo-email-accounts"
              title="Used by"
              tabs={[
                {
                  key: "accounts",
                  name: "Accounts",
                  lines: email.accounts.length ? (
                  <ul className="grid gap-2.5">
                    {email.accounts.map((account) => (
                      // The name has the card's whole width; its state, project and why it stopped go under it, full
                      // width: beside "Banned" the name read "u/sample_b..." and the reason ran over four lines in a
                      // thin column (polish batch 11).
                      <li key={account.id} className="grid min-w-0 gap-0.5 text-sm">
                        <span className="flex min-w-0 items-start gap-2">
                          {isNetwork(account.platform) ? <span className="pt-0.5"><NetworkIcon network={account.platform} /></span> : null}
                          <Link to="/admin/projects" search={{ section: "accounts", open: account.id }} className="min-w-0 font-medium [overflow-wrap:anywhere] hover:underline">
                            {accountWords(account)}
                          </Link>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          <span className={cn(account.state === "banned" || account.state === "stopped" ? "text-destructive" : "text-muted-foreground")}>
                            {ACCOUNT_STATE_LABELS[account.state]}
                          </span>
                          {" · "}
                          {[account.project?.name ?? "No project", account.importance === "important" ? "Important" : null].filter(Boolean).join(" · ")}
                        </span>
                        {account.why ? <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{account.why}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <DetailNote>Free: no account is on this email yet. Pick it when you add an account.</DetailNote>
                  ),
                },
                {
                  key: "emails",
                  name: "Emails",
                  lines: email.linked.length ? (
                  <ul className="grid gap-1.5">
                    {email.linked.map((link) => (
                      <li key={link.id} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                        <Link to="/admin/anti-detect" search={{ section: "emails", open: link.id }} className="truncate font-medium hover:underline">
                          {link.address}
                        </Link>
                        <span className={cn("shrink-0 text-xs", link.banned ? "text-destructive" : "text-muted-foreground")}>
                          {link.banned ? "Banned" : `by ${link.through}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <DetailNote>No other saved email names this one as its recovery email, or shares its recovery phone.</DetailNote>
                  ),
                },
                {
                  key: "signed-in",
                  name: "Signed in",
                  lines: email.signIns.length ? (
                  <ul className="grid gap-1.5">
                    {email.signIns.map((row) => (
                      <li key={row.profileId} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                        <Link to="/admin/anti-detect" search={{ section: "profiles", open: row.profileId }} className="truncate font-medium hover:underline">
                          {row.profileName}
                        </Link>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {row.signedIn ? "Open" : "Signed out"} · {listTimeText(row.seenAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <DetailNote>
                    Not seen open in any browser profile yet. A profile shows here once this mailbox is made in it, or once the daily read finds it signed in there.
                  </DetailNote>
                  ),
                },
              ]}
            />
            <PanelCard
              icon={<WaypointsIcon />}
              storageId="promo-email-map"
              title="Link map"
              tip={MAP_TIP}
            >
              <button
                type="button"
                className="block w-full rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Open the link map larger"
                onClick={() => setMapOpen(true)}
              >
                <EmailLinkMap email={email} />
              </button>
            </PanelCard>
          </>
        }
        footer={<RecordFooter kind="anti-detect-email" defaults={["inbox", "mailbox", "bans"]} label="More for this email" actions={actions} />}
      />
      <FormDropdown
        open={mapOpen}
        title="Link map"
        tip={MAP_TIP}
        width="44rem"
        onClose={() => setMapOpen(false)}
      >
        <EmailLinkMap email={email} large />
      </FormDropdown>
    </>
  )
}

/** What the map of an email's links shows, behind the "i" of its block and of its large one. */
const MAP_TIP = "Its accounts, what each runs on and the proxy it goes out through. Red is banned."

/** "u/name", or the network and "not signed in" for one whose handle was never read. */
function accountWords(account: EmailAccount): string {
  return account.handle ? handleWords(account.platform, account.handle) : `${appName(account.platform)} account, not signed in`
}

/** The country it was made in, when that is known. */
function MadeIn({ email }: { email: EmailView }) {
  return <PropertyFact icon={<MapPinIcon />} label="Made in" value={email.country ? countryName(email.country) : "Not known yet"} tone={email.country ? "plain" : "empty"} />
}

/** Everything that happened to the email, newest first (part 14). */
function EmailHistory({ emailId }: { emailId: string }) {
  const [state, setState] = React.useState<{ entries: EmailEvent[] | null; error: string | null }>({ entries: null, error: null })
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadEmailHistory(emailId).then(
      (entries) => {
        if (live) setState({ entries, error: null })
      },
      (failure: unknown) => {
        if (live) setState({ entries: null, error: getEmailsErrorMessage(failure) })
      }
    )
    return () => {
      live = false
    }
  }, [emailId, attempt])

  if (state.error) return <ErrorRow message={state.error} onRetry={() => setAttempt((count) => count + 1)} />
  if (!state.entries) return <LoadingRow label="Reading the history" />
  if (!state.entries.length) return <DetailNote>Nothing has been recorded about this email yet.</DetailNote>
  return (
    <ul className="grid gap-2.5">
      {state.entries.map((entry) => (
        <li key={entry.id} className="grid gap-0.5 text-sm">
          <span className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium">{EMAIL_EVENT_WORDS[entry.kind] ?? entry.kind}</span>
            <span className="text-xs text-muted-foreground">{formatDateTime(entry.at)}</span>
          </span>
          {entry.detail ? <span className="text-xs text-muted-foreground">{entry.detail}</span> : null}
        </li>
      ))}
    </ul>
  )
}

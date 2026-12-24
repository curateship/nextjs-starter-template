import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  BanIcon,
  EyeIcon,
  EyeOffIcon,
  HistoryIcon,
  KeyRoundIcon,
  LinkIcon,
  Loader2Icon,
  MailIcon,
  MonitorIcon,
  NetworkIcon as MapIcon,
  UsersIcon,
} from "lucide-react"

import { EmailLinkMap } from "@/components/anti-detect/email-link-map"
import { UnfinishedEmailLine } from "@/components/anti-detect/unfinished-email"
import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { EmailMailCards } from "@/components/anti-detect/email-mail-cards"
import type { RowMenuItem } from "@/components/crm/crm-row"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { useNow } from "@/components/video-assets/use-time-so-far"
import { countryName } from "@/lib/account-emails/mailbox"
import { ACCOUNT_STATE_LABELS, EMAIL_EVENT_WORDS, isFree } from "@/lib/account-emails/words"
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
import { formatDateTime, formatTimeAgo } from "@/lib/format/format-time"
import { handleWords, isNetwork } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

const NO_GROUP = "none"

/**
 * One email on the right of the Anti Detect dashboard's Emails (Emails task),
 * drawn as the dashboard's other records are.
 *
 * - **Header:** the address, how many accounts and its state, and its ⋮.
 *   General holds the address, the recovery email and phone (part 7), the
 *   password and authenticator (part 8), and its folder, label and tags
 *   (part 16), each saving itself; then Mark as disabled or working (part 6)
 *   and Delete in red.
 * - **Body:** grey cards of facts: Accounts on it, its Mailbox with the links
 *   and accounts found in it (`EmailMailCards`), What to watch (its bans
 *   and every warning), Sign-in, Linked emails, Signed in on (part 18), the
 *   Link map (part 19) and History (part 14).
 * - **Footer:** its bans in words, and the Bans list filtered to it.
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
  actions: RowMenuItem[]
  onShowInbox: () => void
  onOpenMailbox: (profileId?: string) => Promise<void>
  /** Shows a profile's browser, where work on this email was left. */
  onShowBrowser: (profileId: string) => void
  onChanged: () => Promise<void>
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [mapOpen, setMapOpen] = React.useState(false)
  // Bumped after a secret is saved, so its box empties again.
  const [secretSaves, setSecretSaves] = React.useState(0)
  // The secret Remove was clicked on, while the question about it shows.
  const [removing, setRemoving] = React.useState<"password" | "totpSecret" | null>(null)
  // Kept after the question shuts, so its words do not change as it fades.
  const [removed, setRemoved] = React.useState<"password" | "totpSecret">("password")
  const [removeBusy, setRemoveBusy] = React.useState(false)
  const banned = bannedOnWords(email.bannedOn)
  const unfinished = page.unfinished.find((work) => work.emailId === email.id)

  const askRemove = (which: "password" | "totpSecret") => () => {
    setMenuOpen(false)
    setRemoved(which)
    setRemoving(which)
  }

  async function remove() {
    if (!removing) return
    setRemoveBusy(true)
    const gone = await save({ [removing]: "" })
    setRemoveBusy(false)
    if (!gone) return
    setSecretSaves((count) => count + 1)
    setRemoving(null)
  }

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

  const runAction = (action: RowMenuItem) => () => {
    setMenuOpen(false)
    action.onSelect()
  }

  const warnings: string[] = []
  if (email.disabledAt) warnings.push(`Marked disabled ${formatTimeAgo(email.disabledAt).toLowerCase()}. It takes no new account, and every account on it waits for Let it run again.`)
  if (email.mail.warnedAt) {
    warnings.push(`At risk: ${email.webInbox === "outlook" ? "Microsoft" : "Google"} sent a warning about this mailbox (${formatTimeAgo(email.mail.warnedAt).toLowerCase()}). Nothing was stopped.`)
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

  const inUse = email.accounts.filter((account) => account.state !== "retired").length

  return (
    <>
      <RecordFrame
        avatar={<MailIcon aria-hidden />}
        title={email.address}
        line={
          email.disabledAt
            ? "Mailbox disabled"
            : isFree(email)
              ? "Free: no account on it"
              : `${email.accounts.length} ${email.accounts.length === 1 ? "account" : "accounts"}${email.country ? ` · made in ${countryName(email.country)}` : ""}`
        }
        hideLabel="Hide the email"
        actions={
          <TabbedMenu
            label="Email menu"
            align="end"
            width="20.4rem"
            open={menuOpen}
            onOpenChange={setMenuOpen}
            tabs={[
              {
                value: "general",
                label: "General",
                content: (
                  <RecordMenuBody>
                    <PickGroup title="Email">
                      <TextPickRow id="email-address" label="Address" value={email.address} onSave={(address) => save({ address })} />
                    </PickGroup>
                    <PickGroup title="Recovery">
                      <TextPickRow
                        id="email-recovery-email"
                        label="Recovery email"
                        value={email.recoveryEmail}
                        placeholder="name@example.com"
                        onSave={(recoveryEmail) => save({ recoveryEmail })}
                      />
                      <TextPickRow
                        id="email-recovery-phone"
                        label="Recovery phone"
                        value={email.recoveryPhone}
                        placeholder="+1 415 555 0100"
                        onSave={(recoveryPhone) => save({ recoveryPhone })}
                      />
                    </PickGroup>
                    <PickGroup title="Sign-in">
                      <TextPickRow
                        key={`password-${secretSaves}`}
                        id="email-password"
                        label="Password"
                        type="password"
                        value=""
                        shown={email.hasPassword ? "Stored" : ""}
                        placeholder={email.hasPassword ? "Stored. Type only to change it." : ""}
                        onSave={async (password) => {
                          if (!password) return true
                          const saved = await save({ password })
                          if (saved) setSecretSaves((count) => count + 1)
                          return saved
                        }}
                      />
                      <TextPickRow
                        key={`totp-${secretSaves}`}
                        id="email-authenticator"
                        label="Authenticator"
                        type="password"
                        value=""
                        shown={email.hasAuthenticator ? "Saved" : ""}
                        placeholder={email.hasAuthenticator ? "Saved. Paste only to change it." : "The secret letters, or the otpauth:// link"}
                        onSave={async (totpSecret) => {
                          if (!totpSecret) return true
                          const saved = await save({ totpSecret })
                          if (saved) setSecretSaves((count) => count + 1)
                          return saved
                        }}
                      />
                    </PickGroup>
                    <PickGroup title="Filing">
                      <PickMenuRow
                        label="Folder"
                        value={email.folder?.name ?? "None"}
                        empty={!email.folder}
                        selected={email.folder?.id ?? NO_GROUP}
                        options={[{ value: NO_GROUP, label: "No folder" }, ...page.folders.map((folder) => ({ value: folder.id, label: folder.name }))]}
                        onPick={(value) => void save({ folderId: value === NO_GROUP ? null : value })}
                      />
                      <PickMenuRow
                        label="Label"
                        value={email.label?.name ?? "None"}
                        empty={!email.label}
                        selected={email.label?.id ?? NO_GROUP}
                        options={[{ value: NO_GROUP, label: "No label" }, ...page.labels.map((label) => ({ value: label.id, label: label.name }))]}
                        onPick={(value) => void save({ labelId: value === NO_GROUP ? null : value })}
                      />
                      <TextPickRow
                        id="email-tags"
                        label="Tags"
                        value={email.tags.join(", ")}
                        placeholder="aged, spare"
                        onSave={(text) => save({ tags: text.split(",").map((tag) => tag.trim()).filter(Boolean) })}
                      />
                    </PickGroup>
                    <RecordMenuActions>
                      {email.hasPassword || email.hasAuthenticator ? (
                        <>
                          {email.hasPassword ? (
                            <MenuAction
                              icon={<KeyRoundIcon className="size-4" />}
                              onClick={askRemove("password")}
                            >
                              Remove the password
                            </MenuAction>
                          ) : null}
                          {email.hasAuthenticator ? (
                            <MenuAction
                              icon={<KeyRoundIcon className="size-4" />}
                              onClick={askRemove("totpSecret")}
                            >
                              Remove the authenticator
                            </MenuAction>
                          ) : null}
                        </>
                      ) : null}
                      {actions
                        .filter((action) => !action.destructive)
                        .map((action) => (
                          <MenuAction key={action.label} icon={action.icon} onClick={runAction(action)}>
                            {action.label}
                          </MenuAction>
                        ))}
                      {actions
                        .filter((action) => action.destructive)
                        .map((action) => (
                          <MenuAction key={action.label} destructive icon={action.icon} onClick={runAction(action)}>
                            {action.label}
                          </MenuAction>
                        ))}
                    </RecordMenuActions>
                  </RecordMenuBody>
                ),
              },
            ]}
          />
        }
        body={
          <>
            <PanelCard icon={<UsersIcon />} storageId="promo-email-accounts" title="Accounts" meta={email.accounts.length}>
              {email.accounts.length ? (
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
              )}
            </PanelCard>
            <EmailMailCards email={email} onShowInbox={onShowInbox} onOpenMailbox={onOpenMailbox} onChanged={onChanged} />
            <PanelCard icon={<BanIcon />} storageId="promo-email-watch" title="What to watch" meta={warnings.length + (banned ? 1 : 0) || undefined}>
              <DetailRows>
                <DetailRow label="Banned on" value={banned ? <span className="text-destructive">{banned}</span> : "None"} />
                {email.recorded ? <DetailRow label="Recorded, not counted" value={`${email.recorded} ${email.recorded === 1 ? "ban" : "bans"}`} /> : null}
                <DetailRow label="Added" value={formatTimeAgo(email.createdAt)} />
                {/* Only an email made here has these two; one typed in shows nothing rather than a blank. */}
                {email.made ? (
                  <>
                    <DetailRow
                      label="Made on"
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
                    <DetailRow
                      label="Made through"
                      // Its country is Made in's, on the next row.
                      value={[email.made.proxyName, email.made.proxyIp].filter(Boolean).join(", ")}
                    />
                  </>
                ) : null}
                <DetailRow label="Made in" value={email.country ? countryName(email.country) : "Not known yet"} />
              </DetailRows>
              {warnings.length ? (
                <ul className="grid gap-1.5">
                  {warnings.map((warning) => (
                    <li key={warning} className="text-sm text-amber-600 dark:text-amber-400">
                      {warning}
                    </li>
                  ))}
                </ul>
              ) : null}
              {banned ? (
                <DetailNote>A new account of an app it was banned on is refused on this email. Every other account on it went at half pace for 2 days after each ban.</DetailNote>
              ) : null}
            </PanelCard>
            <PanelCard icon={<KeyRoundIcon />} storageId="promo-email-sign-in" title="Sign-in">
              <SignInFacts email={email} />
              {unfinished ? <UnfinishedEmailLine work={unfinished} onShowBrowser={() => onShowBrowser(unfinished.profileId)} /> : null}
            </PanelCard>
            <PanelCard icon={<LinkIcon />} storageId="promo-email-linked" title="Linked emails" meta={email.linked.length || undefined}>
              <DetailRows>
                <DetailRow label="Recovery email" value={email.recoveryEmail || "None"} />
                <DetailRow label="Recovery phone" value={email.recoveryPhone || "None"} />
              </DetailRows>
              {email.linked.length ? (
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
              )}
            </PanelCard>
            <PanelCard icon={<MonitorIcon />} storageId="promo-email-signed-in-on" title="Signed in on" meta={email.signIns.length || undefined}>
              {email.signIns.length ? (
                <ul className="grid gap-1.5">
                  {email.signIns.map((row) => (
                    <li key={row.profileId} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                      <Link to="/admin/anti-detect" search={{ section: "profiles", open: row.profileId }} className="truncate font-medium hover:underline">
                        {row.profileName}
                      </Link>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {row.signedIn ? "Open" : "Signed out"} · {formatTimeAgo(row.seenAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <DetailNote>
                  Not seen open in any browser profile yet. A profile shows here once this mailbox is made in it, or once the daily read finds it signed in there.
                </DetailNote>
              )}
            </PanelCard>
            <PanelCard icon={<MapIcon />} storageId="promo-email-link-map" title="Link map">
              <button
                type="button"
                className="block w-full rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Open the link map larger"
                onClick={() => setMapOpen(true)}
              >
                <EmailLinkMap email={email} />
              </button>
            </PanelCard>
            <PanelCard icon={<HistoryIcon />} storageId="promo-email-history" title="History">
              <EmailHistory emailId={email.id} />
            </PanelCard>
          </>
        }
        footer={
          <>
            {/* The ban is said once, in What to watch's Banned on; the foot says how much the address is used. */}
            <FooterState>
              <span className="text-muted-foreground">{inUse ? `${inUse} in use` : "Not in use"}</span>
            </FooterState>
            <Button asChild variant="outline">
              <Link to="/admin/anti-detect" search={{ section: "bans", email: email.id }}>
                <BanIcon />
                Its bans
              </Link>
            </Button>
          </>
        }
      />
      <Dialog open={mapOpen} onOpenChange={setMapOpen}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Link map</DialogTitle>
            <DialogDescription>
              {email.address}, its accounts, what each runs on and the proxy it goes out through. Red is banned.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <EmailLinkMap email={email} large />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setMapOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={removed === "password" ? "Remove the password?" : "Remove the authenticator?"}
        description={
          removed === "password"
            ? `Content forgets the password of ${email.address}. This cannot be undone. One that Content made is kept nowhere else, so copy it from Sign-in first if you still need it.`
            : `Content forgets the authenticator secret of ${email.address} and stops showing its codes. This cannot be undone, and ${email.webInbox === "outlook" ? "Microsoft" : email.webInbox === "gmail" ? "Google" : "the provider"} never shows the same secret again.`
        }
        confirmLabel={removed === "password" ? "Remove the password" : "Remove the authenticator"}
        loading={removeBusy}
        onConfirm={() => void remove()}
      />
    </>
  )
}

/** "u/name", or the network and "not signed in" for one whose handle was never read. */
function accountWords(account: EmailAccount): string {
  return account.handle ? handleWords(account.platform, account.handle) : `${appName(account.platform)} account, not signed in`
}

/** The password behind the eye (part 8; Tyler, 29 Nov 2026: "After pressing the eye") and the authenticator's current code. */
function SignInFacts({ email }: { email: EmailView }) {
  const [password, setPassword] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [code, setCode] = React.useState<{ code: string; secondsLeft: number; until: number } | null>(null)
  const now = useNow(code !== null)
  const [codeError, setCodeError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)

  // The code is read again each time it runs out, while the card shows it.
  React.useEffect(() => {
    if (!email.hasAuthenticator) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    loadEmailCode(email.id).then(
      (next) => {
        if (!live) return
        setCode(next ? { ...next, until: Date.now() + next.secondsLeft * 1000 } : null)
        setCodeError(null)
        if (next) timer = setTimeout(() => setTick((count) => count + 1), next.secondsLeft * 1000 + 250)
      },
      (failure: unknown) => {
        if (live) setCodeError(getEmailsErrorMessage(failure))
      }
    )
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [email.id, email.hasAuthenticator, tick])

  async function toggle() {
    if (password !== null) {
      setPassword(null)
      return
    }
    setBusy(true)
    try {
      setPassword((await showEmailPassword(email.id)).password)
    } catch (failure) {
      showErrorToast(getEmailsErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DetailRows>
      <DetailRow
        label="Password"
        value={
          email.hasPassword ? (
            <span className="flex min-w-0 items-center justify-end gap-1">
              <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{password ?? "••••••••"}</span>
              {password ? <CopyIconButton text={password} label="Copy the password" failed="This browser would not copy. Select the password and copy it by hand." /> : null}
              <Hint label={password === null ? "Show the password" : "Hide the password"}>
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy} onClick={() => void toggle()} aria-label={password === null ? "Show the password" : "Hide the password"}>
                  {busy ? <Loader2Icon className="animate-spin" /> : password === null ? <EyeIcon /> : <EyeOffIcon />}
                </Button>
              </Hint>
            </span>
          ) : (
            "None saved"
          )
        }
      />
      <DetailRow
        label="Authenticator code"
        value={
          !email.hasAuthenticator ? (
            "None saved"
          ) : codeError ? (
            <span className="text-destructive">{codeError}</span>
          ) : code ? (
            <span className="flex items-center gap-1 font-mono">
              {code.code}{" "}
              <span className="font-sans text-xs text-muted-foreground tabular-nums">
                {now === null ? code.secondsLeft : Math.max(0, Math.min(code.secondsLeft, Math.ceil((code.until - now) / 1000)))}s
              </span>
              <CopyIconButton text={code.code} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
            </span>
          ) : (
            <Loader2Icon className="size-4 animate-spin" />
          )
        }
      />
      <DetailRow label="Inbox reader" value={email.webInbox ? `Reads ${email.webInbox === "gmail" ? "Gmail" : "Outlook"} once a day for codes, confirm links, ban emails and warnings` : "Not for this provider"} />
    </DetailRows>
  )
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

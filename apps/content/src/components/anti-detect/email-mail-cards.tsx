import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ChevronDownIcon, ClockIcon, InboxIcon, Link2Icon, Loader2Icon, MailSearchIcon, MonitorIcon, RefreshCwIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { AddAccountFor, type AddAccountRequest } from "@/components/anti-detect/add-account-for"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { NetworkIcon } from "@/components/social/network-icon"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { EmailView } from "@/lib/api/account-emails"
import { mailboxErrorMessage, openConfirmLink, readMailNow } from "@/lib/api/mailboxes"
import { mailboxPlaces } from "@/lib/account-emails/words"
import { appName } from "@/lib/bans/options"
import { isNetwork } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * An email's mailbox on its right panel (`workspace/docs/mailbox-inbox.md`):
 * the last read with Show inbox, Open mailbox and Read now, then the confirm
 * links that wait for Open with the sites each may go to, then the networks a
 * welcome email names that no account on this email is on, each with Add
 * account.
 */
export function EmailMailCards({
  email,
  onShowInbox,
  onOpenMailbox,
  onChanged,
}: {
  email: EmailView
  onShowInbox: () => void
  /** Opens it in the profile named, or in its first one. */
  onOpenMailbox: (profileId?: string) => Promise<void>
  onChanged: () => Promise<void>
}) {
  const [opening, setOpening] = React.useState(false)
  const [link, setLink] = React.useState("")
  const [asking, setAsking] = React.useState(false)
  // `opened` once its window shows; until then the button that was clicked spins.
  const [adding, setAdding] = React.useState<(AddAccountRequest & { state: "opening" | "open" | "shut" }) | null>(null)
  const { mail, mailboxProfiles: profiles } = email

  async function openIn(profileId?: string) {
    setOpening(true)
    try {
      await onOpenMailbox(profileId)
    } finally {
      setOpening(false)
    }
  }

  async function readNow() {
    setAsking(true)
    try {
      await readMailNow({ emailId: email.id })
      await onChanged()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setAsking(false)
    }
  }

  async function confirm(id: string) {
    setLink(id)
    try {
      await openConfirmLink(id)
      await onChanged()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setLink("")
    }
  }

  const openButton = (
    <Button type="button" variant="outline" size="sm" className="bg-background" disabled={opening} onClick={profiles.length > 1 ? undefined : () => void openIn()}>
      {opening ? <Loader2Icon className="animate-spin" /> : <MonitorIcon />}
      Open mailbox
      {profiles.length > 1 ? <ChevronDownIcon /> : null}
    </Button>
  )

  return (
    <>
      <PanelCard icon={<InboxIcon />} storageId="promo-email-mailbox" title="Mailbox" meta={mail.unread ? `${mail.unread} new` : undefined}>
        {email.webInbox ? (
          <>
            <PropertyRows>
              <PropertyFact icon={<ClockIcon />} label="Last read" value={mail.reading ? "Reading it now" : mail.readAt ? listTimeText(mail.readAt) : "Not yet"} tone={mail.reading || mail.readAt ? "plain" : "empty"} />
              <PropertyFact
                icon={<MonitorIcon />}
                label="Read in"
                tone={profiles[0] ? "plain" : "empty"}
                value={
                  profiles[0] ? (
                    <Link to="/admin/anti-detect" search={{ section: "profiles", open: profiles[0].id }} className="hover:underline">
                      {profiles[0].name}
                    </Link>
                  ) : (
                    "No profile yet"
                  )
                }
              />
            </PropertyRows>
            {mail.error && !mail.reading ? <p className="text-sm text-destructive">{mail.error}</p> : null}
            {profiles.length ? null : <DetailNote>Make or sign in to this mailbox in a browser profile first. It is read there once a day.</DetailNote>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="bg-background" onClick={onShowInbox}>
                <InboxIcon />
                Show inbox
              </Button>
              {profiles.length > 1 ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>{openButton}</DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {mailboxPlaces(email).map((place) => (
                      <DropdownMenuItem key={place.id} onSelect={() => void openIn(place.id)}>
                        {place.words}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                openButton
              )}
              <Button type="button" variant="outline" size="sm" className="bg-background" disabled={asking || mail.reading} onClick={() => void readNow()}>
                {asking || mail.reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                Read now
              </Button>
            </div>
          </>
        ) : (
          <DetailNote>Content reads Gmail and Outlook mailboxes only.</DetailNote>
        )}
      </PanelCard>
      {mail.links.length ? (
        <PanelCard icon={<Link2Icon />} storageId="promo-email-links" title="Links to confirm" meta={mail.links.length}>
          <ul className="grid gap-3">
            {mail.links.map((one) => (
              <li key={one.id} className="grid gap-1 text-sm">
                <span className="font-medium [overflow-wrap:anywhere]">{one.words}</span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {[isNetwork(one.network) ? appName(one.network) : "", one.sender, listTimeText(one.at)].filter(Boolean).join(" · ")}
                </span>
                {/* The sites the browser holds it to, as plain words: the link itself is never kept. */}
                {one.sites.length ? <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Opens only on {one.sites.join(" or ")}</span> : null}
                {one.error ? <span className="text-xs text-destructive">{one.error}</span> : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start bg-background"
                  disabled={link !== "" || one.opening}
                  aria-label={`Open the link in ${one.words}`}
                  onClick={() => void confirm(one.id)}
                >
                  {link === one.id || one.opening ? <Loader2Icon className="animate-spin" /> : null}
                  {one.opening ? "Opening" : "Open"}
                </Button>
              </li>
            ))}
          </ul>
        </PanelCard>
      ) : null}
      {mail.found.length ? (
        <PanelCard icon={<MailSearchIcon />} storageId="promo-email-found" title="Found in the mailbox" meta={mail.found.length}>
          <ul className="grid gap-2">
            {mail.found.map(({ network, at }) => (
              <li key={network} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                {isNetwork(network) ? <NetworkIcon network={network} /> : null}
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{appName(network)}</span>
                  <span className="block text-xs text-muted-foreground">Welcome email: {listTimeText(at)}</span>
                </span>
                {isNetwork(network) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="bg-background"
                    aria-label={`New account on ${appName(network)}`}
                    disabled={adding !== null && adding.state !== "shut"}
                    onClick={() => setAdding(adding?.network === network ? { ...adding, state: "open" } : { network, profileId: profiles[0]?.id ?? null, email: email.address, state: "opening" })}
                  >
                    {adding?.network === network && adding.state === "opening" ? <Loader2Icon className="animate-spin" /> : null}
                    New account
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <DetailNote>The mailbox is signed up there, and no account on this email is on it.</DetailNote>
        </PanelCard>
      ) : null}
      {adding ? (
        <AddAccountFor
          key={adding.network}
          request={adding}
          // Shut, it stays with what was typed.
          open={adding.state !== "shut"}
          onOpened={() => setAdding((current) => (current ? { ...current, state: "open" } : current))}
          onFailed={() => setAdding(null)}
          onClose={() => setAdding((current) => (current ? { ...current, state: "shut" } : current))}
          onAdded={async () => {
            setAdding(null)
            await onChanged()
          }}
        />
      ) : null}
    </>
  )
}

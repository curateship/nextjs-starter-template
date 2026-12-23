import * as React from "react"
import { Link } from "@tanstack/react-router"
import { proxyPicks } from "@/lib/browser/proxy-picks"
import { Loader2Icon, MonitorIcon, RotateCwIcon, UsersIcon } from "lucide-react"

import { NewestMailCard, ProfileEmailCard } from "@/components/anti-detect/profile-mail-cards"
import { ProfileBackupsPanel } from "@/components/browser/profile-backups-panel"
import { ProfileHistory } from "@/components/browser/profile-dialog"
import { ProfileIdentityPanel } from "@/components/browser/profile-identity-panel"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import type { RowMenuItem } from "@/components/crm/crm-row"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { browserWords } from "@/lib/anti-detect/rows"
import { getProfileErrorMessage, saveProfile, type ProfileRow, type ProfilesPage } from "@/lib/api/browser/profiles"
import { countryName } from "@/lib/account-emails/mailbox"
import type { EmailView, UnfinishedEmail } from "@/lib/api/account-emails"
import { isSignedIn, signedInWords } from "@/lib/browser/wording"
import { formatTimeAgo } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

/** The value a pick uses for "none", since a choice cannot be empty. */
const NONE = "none"

type ProfileFields = Parameters<typeof saveProfile>[1]

/**
 * One browser profile on the right of the Anti Detect dashboard's Profiles,
 * drawn as the shell's records are (Tyler, 12 Nov 2026: "the right panel is
 * mostly not using ui standards. Look at how shell does it").
 *
 * - **Header:** its name, the browser's state, and its ⋮. The ⋮'s General
 *   tab holds what can be changed, as grouped rows that each save themselves:
 *   Name and Notes, the proxy it goes out through, and its folder, label and
 *   tags. Then Open or Show, Stop, Duplicate, and Delete in red.
 * - **Body:** grey `PanelCard`s of facts: Newest mail while its browser shows
 *   in the middle, Browser (its proxy, last test and
 *   country, Restart for a browser on its old proxy), Accounts, Email, Its
 *   machine, Site check, Backups and History.
 * - **Footer:** how many are signed in, and Open browser, or Show browser
 *   while it runs.
 */
export function ProfileRecord({
  profile,
  page,
  actions,
  emails,
  unfinished,
  showsBrowser,
  onOpenBrowser,
  onRestart,
  onMakeEmail,
  onChanged,
}: {
  profile: ProfileRow
  page: ProfilesPage
  actions: RowMenuItem[]
  /** The mailboxes made on it or seen signed in on it. */
  emails: readonly EmailView[]
  /** An email being made or changed in its browser, left unfinished. */
  unfinished: UnfinishedEmail | undefined
  /** Its browser is in the middle panel, so its newest mail goes first here. */
  showsBrowser: boolean
  /** Opens the browser, or shows it while it runs. */
  onOpenBrowser: () => void
  onRestart: (profile: ProfileRow) => Promise<void>
  onMakeEmail: () => void
  /** The profile changed: a field saved, a check, a new identity, a backup. */
  onChanged: () => Promise<void>
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [restarting, setRestarting] = React.useState(false)
  const running = profile.browser !== "stopped"
  const signedIn = profile.accounts.filter(isSignedIn).length
  const proxy = page.proxies.find((one) => one.id === profile.proxy?.id) ?? null
  const proxyName = profile.proxy ? profile.proxy.label || profile.proxy.host : "This computer's own address"
  // Cut to the two capitals the browser's own country is kept in, so the two compare like with like.
  const proxyCountry = (proxy?.lastTestResult?.country || proxy?.country || "").trim().toUpperCase().slice(0, 2)
  // A proxy in another country moves every signed-in account with it: said, never refused.
  const proxyCity = proxy?.lastTestResult?.city || ""
  const jump =
    profile.lastCountry && proxyCountry && profile.lastCountry !== proxyCountry
      ? `This profile last went out from ${countryName(profile.lastCountry)}. Its proxy goes out from ${countryName(proxyCountry)}, so the sites it is signed in to see the accounts jump countries.`
      : // The same country from another city is said too, more softly (Proxy quality, part 42).
        profile.lastCity && proxyCity && profile.lastCity !== proxyCity
        ? `This profile last went out from ${profile.lastCity}. Its proxy now comes out in ${proxyCity}, so the sites it is signed in to see the accounts move cities.`
        : null

  /** Saves one change, with the rest of the profile as it is. */
  async function saveField(patch: Partial<ProfileFields>): Promise<boolean> {
    try {
      await saveProfile(profile.id, {
        name: profile.name,
        proxyId: profile.proxy?.id ?? null,
        notes: profile.notes,
        folderId: profile.folderId,
        labelId: profile.labelId,
        tags: profile.tags,
        ...patch,
      })
      await onChanged()
      return true
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
      return false
    }
  }

  const runAction = (action: RowMenuItem) => () => {
    setMenuOpen(false)
    action.onSelect()
  }
  const folder = page.folders.find((one) => one.id === profile.folderId)
  const label = page.labels.find((one) => one.id === profile.labelId)

  return (
    <RecordFrame
      avatar={<MonitorIcon aria-hidden />}
      title={profile.name}
      line={browserWords(profile)}
      hideLabel="Hide the profile"
      actions={
        <TabbedMenu
          label="Profile menu"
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
                  <PickGroup title="Profile">
                    <TextPickRow id="profile-name" label="Name" value={profile.name} placeholder="Main" onSave={(name) => saveField({ name })} />
                    <TextPickRow id="profile-notes" label="Notes" value={profile.notes} multiline onSave={(notes) => saveField({ notes })} />
                  </PickGroup>
                  <PickGroup title="Goes out through">
                    <PickMenuRow
                      label="Proxy"
                      value={proxyName}
                      options={[
                        { value: NONE, label: "This computer's own address" },
                        // Good first, Bad left out (Proxy quality, part 28).
                        ...proxyPicks(
                          page.proxies.map((one) => ({ ...one, country: one.lastTestResult?.country || one.country })),
                          profile.proxy?.id ?? null
                        ),
                      ]}
                      selected={profile.proxy?.id ?? NONE}
                      onPick={(value) => void saveField({ proxyId: value === NONE ? null : value })}
                    />
                  </PickGroup>
                  <PickGroup title="Sorting">
                    <PickMenuRow
                      label="Folder"
                      value={folder?.name ?? "None"}
                      empty={!folder}
                      options={[{ value: NONE, label: "No folder" }, ...page.folders.map((one) => ({ value: one.id, label: one.name }))]}
                      selected={profile.folderId ?? NONE}
                      onPick={(value) => void saveField({ folderId: value === NONE ? null : value })}
                    />
                    <PickMenuRow
                      label="Label"
                      value={label?.name ?? "None"}
                      empty={!label}
                      options={[{ value: NONE, label: "No label" }, ...page.labels.map((one) => ({ value: one.id, label: one.name }))]}
                      selected={profile.labelId ?? NONE}
                      onPick={(value) => void saveField({ labelId: value === NONE ? null : value })}
                    />
                    <TextPickRow
                      id="profile-tags"
                      label="Tags"
                      value={profile.tags.join(", ")}
                      placeholder="warm, us-east"
                      onSave={(tags) => saveField({ tags: tags.split(",") })}
                    />
                  </PickGroup>
                  <RecordMenuActions>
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
          {showsBrowser ? <NewestMailCard key={profile.id} profileId={profile.id} /> : null}
          {/* No "· Stopped" after the title: the narrowest panel cut it to "Browser · Sto…" at 1280, and the
              header's line under the name already says it (polish batch 14). */}
          <PanelCard icon={<MonitorIcon />} storageId="promo-profile-browser" title="Browser">
            <DetailRows>
              <DetailRow label="Proxy" value={proxyName} />
              <DetailRow label="Last test" value={profile.proxy ? <ProxyTestBadge result={profile.proxy.lastTestResult} compact /> : "None"} />
              <DetailRow label="Last went out from" value={profile.lastCountry ? countryName(profile.lastCountry) : "Not yet"} />
              <DetailRow label="Last ran" value={profile.lastRanAt ? formatTimeAgo(profile.lastRanAt) : "Never"} />
            </DetailRows>
            {jump ? <p className="text-sm text-destructive">{jump}</p> : null}
            {profile.onOldProxy ? (
              <>
                <DetailNote>The open browser is still on the proxy it opened with. It changes when the browser restarts.</DetailNote>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start bg-background"
                  disabled={restarting}
                  onClick={async () => {
                    setRestarting(true)
                    try {
                      await onRestart(profile)
                    } finally {
                      setRestarting(false)
                    }
                  }}
                >
                  {restarting ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
                  Restart it now
                </Button>
              </>
            ) : null}
          </PanelCard>
          {/* Every account on the profile with its state; only the foot counts who is signed in, so "Reddit:
              needs a person" no longer reads as "1 signed in" (polish batch 16). */}
          <PanelCard icon={<UsersIcon />} storageId="promo-profile-signed-in" title="Accounts" meta={profile.accounts.length}>
            {profile.accounts.length ? (
              <ul className="grid gap-2">
                {profile.accounts.map((account) => (
                  <li key={account.id} className="min-w-0 text-sm">
                    <Link to="/admin/projects" search={{ section: "accounts", open: account.id }} className="font-medium [overflow-wrap:anywhere] hover:underline">
                      {signedInWords(account)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <DetailNote>No account uses it yet. An account picks this profile when it is added.</DetailNote>
            )}
          </PanelCard>
          <ProfileEmailCard
            profileId={profile.id}
            emails={emails}
            unfinished={unfinished}
            onShowBrowser={showsBrowser ? undefined : onOpenBrowser}
            onMakeEmail={onMakeEmail}
          />
          <ProfileIdentityPanel profile={profile} onChanged={onChanged} />
          <ProfileBackupsPanel profile={profile} onChanged={onChanged} />
          <ProfileHistory profileId={profile.id} />
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {signedIn ? `${signedIn} signed in` : "Nobody signed in"}
            </span>
          </FooterState>
          <Button type="button" disabled={profile.closing && !profile.waitingForProgram} onClick={onOpenBrowser}>
            {(profile.browser === "opening" || profile.closing) && !profile.waitingForProgram ? <Loader2Icon className="animate-spin" /> : <MonitorIcon />}
            {running ? "Show browser" : "Open browser"}
          </Button>
        </>
      }
    />
  )
}

import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ActivityIcon,
  ClockIcon,
  FolderIcon,
  GlobeIcon,
  Loader2Icon,
  MapPinIcon,
  MonitorIcon,
  RotateCwIcon,
  StickyNoteIcon,
  TagIcon,
  TagsIcon,
  UsersIcon,
} from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { NewestMailCard, ProfileEmailCard } from "@/components/anti-detect/profile-mail-cards"
import { ProfileBackupsPanel } from "@/components/browser/profile-backups-panel"
import { ProfileHistory } from "@/components/browser/profile-dialog"
import { ProfileIdentityPanel } from "@/components/browser/profile-identity-panel"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { Button } from "@/components/ui/button"
import { countryName } from "@/lib/account-emails/mailbox"
import { browserWords } from "@/lib/anti-detect/rows"
import type { EmailView, UnfinishedEmail } from "@/lib/api/account-emails"
import { getProfileErrorMessage, saveProfile, type ProfileRow, type ProfilesPage } from "@/lib/api/browser/profiles"
import { proxyPicks } from "@/lib/browser/proxy-picks"
import { isSignedIn, signedInWords } from "@/lib/browser/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The value a pick uses for "none", since a choice cannot be empty. */
const NONE = "none"

type ProfileFields = Parameters<typeof saveProfile>[1]

/**
 * One browser profile on the right of the Anti Detect dashboard's Profiles,
 * in the shared record (`RecordFrame`).
 *
 * - **The dot** after its name is its browser: open, opening or stopped. It
 *   turns orange when its proxy failed, or when the accounts would be seen
 *   moving country or city.
 * - **Details** holds its fields, each saving itself, in three tabs: General,
 *   Connection and History. Newest mail comes before it while its browser shows
 *   in the middle, and Accounts, Email, Its machine, Site check and Backups
 *   after.
 * - **Footer:** what its row offers, Open browser first.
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
  actions: RecordAction[]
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
  const [restarting, setRestarting] = React.useState(false)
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

  const folder = page.folders.find((one) => one.id === profile.folderId)
  const label = page.labels.find((one) => one.id === profile.labelId)
  const status =
    profile.browser === "open"
      ? ("live" as const)
      : profile.browser === "opening" || profile.closing
        ? ("coming" as const)
        : ("quiet" as const)

  return (
    <RecordFrame
      avatar={<MonitorIcon aria-hidden />}
      title={profile.name}
      line={signedIn ? `${signedIn} signed in` : "Nobody signed in"}
      status={{ label: browserWords(profile), dot: STATUS_DOT[status] }}
      hideLabel="Hide the profile"
      body={
        <>
          {jump ? <RecordNotice>{jump}</RecordNotice> : null}
          {proxy?.lastTestResult?.ok === false ? <RecordNotice>{`Its proxy, ${proxyName}, failed its last test.`}</RecordNotice> : null}
          {showsBrowser ? <NewestMailCard key={profile.id} profileId={profile.id} /> : null}
          <RecordDetails
            storageId="anti-detect-profile-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow icon={<MonitorIcon />} label="Name" value={profile.name} placeholder="Main" onCommit={(name) => void saveField({ name })} />
                    <PropertyMenuRow
                      icon={<FolderIcon />}
                      label="Folder"
                      value={folder?.name ?? "None"}
                      tone={folder ? "plain" : "empty"}
                      options={[{ value: NONE, label: "No folder" }, ...page.folders.map((one) => ({ value: one.id, label: one.name }))]}
                      selected={profile.folderId ?? NONE}
                      onPick={(value) => void saveField({ folderId: value === NONE ? null : value })}
                    />
                    <PropertyMenuRow
                      icon={<TagIcon />}
                      label="Label"
                      value={label?.name ?? "None"}
                      tone={label ? "plain" : "empty"}
                      options={[{ value: NONE, label: "No label" }, ...page.labels.map((one) => ({ value: one.id, label: one.name }))]}
                      selected={profile.labelId ?? NONE}
                      onPick={(value) => void saveField({ labelId: value === NONE ? null : value })}
                    />
                    <PropertyTextRow
                      icon={<TagsIcon />}
                      label="Tags"
                      value={profile.tags.join(", ")}
                      placeholder="warm, us-east"
                      onCommit={(tags) => void saveField({ tags: tags.split(",") })}
                    />
                    <PropertyTextRow icon={<StickyNoteIcon />} label="Notes" value={profile.notes} multiline onCommit={(notes) => void saveField({ notes })} />
                  </PropertyRows>
                ),
              },
              {
                key: "connection",
                name: "Connection",
                lines: (
                  <>
                    <PropertyRows>
                      <PropertyMenuRow
                        icon={<GlobeIcon />}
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
                      <PropertyFact
                        icon={<ActivityIcon />}
                        label="Last test"
                        value={profile.proxy ? <ProxyTestBadge result={profile.proxy.lastTestResult} compact /> : "None"}
                        tone={profile.proxy ? "plain" : "empty"}
                      />
                      <PropertyFact
                        icon={<MapPinIcon />}
                        label="Went out from"
                        value={profile.lastCountry ? countryName(profile.lastCountry) : "Not yet"}
                        tone={profile.lastCountry ? "plain" : "empty"}
                        tip="The country its browser last came out in."
                      />
                      <PropertyFact
                        icon={<ClockIcon />}
                        label="Last ran"
                        value={profile.lastRanAt ? listTimeText(profile.lastRanAt) : "Never"}
                        tone={profile.lastRanAt ? "plain" : "empty"}
                      />
                    </PropertyRows>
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
                  </>
                ),
              },
              { key: "history", name: "History", lines: <ProfileHistory profileId={profile.id} /> },
            ]}
          />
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
        </>
      }
      footer={<RecordFooter kind="anti-detect-profile" defaults={["browser", "stop", "email"]} label="More for this profile" actions={actions} />}
    />
  )
}

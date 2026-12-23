import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { createProfile } from "@/lib/api/dating/profiles"
import { datingErrorMessage } from "@/lib/dating/errors"
import { DATING_APP_WORDS, DATING_APPS, PROFILE_NAME_MAX, type DatingApp } from "@/lib/dating/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { LeadAvatar } from "./lead-avatar"
import { PairingSteps } from "./phone-panel"
import { DatingPicture } from "./picture"

/**
 * Profiles on the Dating dashboard (task "features/06-profiles", Tyler,
 * 20 Oct 2026): one member runs several dating profiles, each one app's
 * account, and the dashboard shows one at a time. The left panel's header
 * names the open one, and its ⋮ switches to another; the Profiles block lists
 * them all with what waits on the member; the middle header has a tab per
 * app; New profile makes one with a copy of the open profile's settings and
 * its pair code.
 */

type ProfileItem = DatingDashboard["profiles"][number]

/** A profile's round mark: its first photo once the phone has read it, else its name's letter. */
function ProfileMark({ profile, className }: { profile: Pick<ProfileItem, "name" | "photoId">; className?: string }) {
  if (profile.photoId) return <DatingPicture pictureId={profile.photoId} alt="" className={cn("size-7 shrink-0 rounded-full", className)} />
  return <LeadAvatar name={profile.name} className={cn("size-7 text-xs", className)} />
}

/** "Tinder · Pixel 8a here" and the like: the app, then where its phone stands. */
function profileWords(profile: ProfileItem): string {
  const phone = profile.phone ? `${profile.phone.name} ${profile.phone.here ? "here" : "away"}` : "no phone yet"
  return `${DATING_APP_WORDS[profile.app].name} · ${phone}`
}

/**
 * The left panel header's title: the open profile's photo or letter, its
 * name and one muted line (its app and phone). Switching moved into the ⋮
 * (Tyler, 18 Nov 2026: "move the profile swicher inside the 3 dotted
 * dropdown"), so the title is words only. In a panel at its narrowest the
 * photo or letter goes and the name takes its room, or "Facebook check"
 * showed as "F…".
 */
export function ProfileTitle({ data }: { data: DatingDashboard }) {
  const open = data.profiles.find((profile) => profile.id === data.profile.id)
  return (
    <span className="@container/title flex min-w-0 items-center gap-2 px-1">
      {open ? (
        <span className="hidden shrink-0 @[10rem]/title:flex">
          <ProfileMark profile={open} className="size-7" />
        </span>
      ) : null}
      <span className="grid min-w-0 leading-tight">
        <span className="truncate text-[0.891rem] font-medium">{data.profile.name}</span>
        {open ? <span className="truncate text-xs text-muted-foreground">{profileWords(open)}</span> : null}
      </span>
    </span>
  )
}

/** Where this browser keeps the profile last opened on each app, for the middle header's tabs. */
const LAST_ON_APP_KEY = "date-dating-last-profile-on-app"

function lastOnApp(): Partial<Record<DatingApp, string>> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(LAST_ON_APP_KEY) ?? "{}")
    return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Partial<Record<DatingApp, string>>) : {}
  } catch {
    return {}
  }
}

/**
 * One tab per dating app, at the start of the middle header (Tyler, 23 Dec
 * 2026: "Add tabs here to seperate dating platforms", then "One tab per
 * app"): Tinder, Facebook Dating, and any other app once a profile uses it.
 *
 * - **A click** opens that app's profile with no page reload. With two
 *   profiles on one app it opens the one opened last on that app, kept in
 *   this browser, or the oldest when nothing is kept. The Profiles block and
 *   the ⋮'s Open profile row still pick between two on the same app.
 * - **They take the place of the section's icon and name**, as the shell's
 *   rule has it for a middle header with tabs (`MiddleHeading`); the left
 *   Dashboards row says which section shows. The button that brings back a
 *   shut left panel stays first.
 * - **Profiles on one app only** draw `fallback`, the icon and name, since a
 *   single tab switches nothing.
 */
export function PlatformTabs({
  data,
  onPickProfile,
  fallback,
}: {
  data: DatingDashboard
  onPickProfile: (accountId: string) => void
  /** The header's start with one app only: the section's icon and name. */
  fallback: React.ReactNode
}) {
  const open = data.profile
  // The open profile is the one opened last on its app.
  React.useEffect(() => {
    try {
      localStorage.setItem(LAST_ON_APP_KEY, JSON.stringify({ ...lastOnApp(), [open.app]: open.id }))
    } catch {
      // Storage may be blocked; a tab then opens its app's oldest profile.
    }
  }, [open.app, open.id])

  const apps = DATING_APPS.filter((app) => data.profiles.some((profile) => profile.app === app))
  if (apps.length < 2) return fallback
  return (
    <>
      <PanelReopenButton side="left" label="Show the page" />
      <DashboardTabs
        value={open.app}
        onValueChange={(app) => {
          if (app === open.app) return
          const onApp = data.profiles.filter((profile) => profile.app === app)
          const kept = lastOnApp()[app as DatingApp]
          const target = onApp.find((profile) => profile.id === kept) ?? onApp[0]
          if (target) onPickProfile(target.id)
        }}
        tabs={apps.map((app) => ({ value: app, label: DATING_APP_WORDS[app].name }))}
      />
    </>
  )
}

/** One profile as a choice in the ⋮'s Open profile row: its mark, its name and its app and phone. */
export function ProfileOption({ profile }: { profile: ProfileItem }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ProfileMark profile={profile} className="size-6" />
      <span className="grid min-w-0">
        <span className="truncate">{profile.name}</span>
        <span className="truncate text-xs text-muted-foreground">{profileWords(profile)}</span>
      </span>
    </span>
  )
}

/**
 * New profile: a name and the app, then the pair code for its phone. The
 * profile starts with a copy of the open profile's settings, apart from
 * Google Calendar, which it connects itself. Hinge shows as coming. Closing
 * the window once the profile is made opens it on the dashboard.
 */
export function NewProfileDialog({
  open,
  copyFrom,
  onClose,
  onMade,
}: {
  open: boolean
  /** The open profile's name, whose settings the new one starts with. */
  copyFrom: string
  onClose: () => void
  /** The profile was made and its code shown; the dashboard switches to it. */
  onMade: (accountId: string) => void
}) {
  const id = React.useId()
  const [name, setName] = React.useState("")
  const [app, setApp] = React.useState<DatingApp>("tinder")
  const [busy, setBusy] = React.useState(false)
  const [invalid, setInvalid] = React.useState(false)
  const [made, setMade] = React.useState<{ accountId: string; code: string; expiresAt: Date } | null>(null)

  // Each opening starts empty.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setName("")
      setApp("tinder")
      setInvalid(false)
      setMade(null)
    }
  }

  async function create() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the profile a name.")
      return
    }
    setBusy(true)
    dismissErrorToast()
    try {
      setMade(await createProfile(name, app))
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const close = () => (made ? onMade(made.accountId) : onClose())

  return (
    <FormDialog open={open} dirty={!made && name.trim() !== ""} busy={busy} onClose={close}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{made ? `Pair a phone for ${name.trim()}` : "New profile"}</DialogTitle>
            <DialogDescription>
              {made
                ? "The profile is made. Pair its phone now, or later from the Phone panel. Done opens it."
                : `One dating app's account, with its own phone, leads, chats and settings. It starts with ${copyFrom}'s settings, to change in its own settings, the ⋮ at the top of the left panel.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {made ? (
              <div className="text-sm">
                <PairingSteps code={made} />
              </div>
            ) : (
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Profile</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="grid gap-2">
                    <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
                    <Input
                      id={`${id}-name`}
                      value={name}
                      maxLength={PROFILE_NAME_MAX}
                      placeholder="Weekends"
                      disabled={busy}
                      aria-invalid={invalid || undefined}
                      onChange={(event) => {
                        setName(event.target.value)
                        if (event.target.value.trim()) setInvalid(false)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault()
                          void create()
                        }
                      }}
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel htmlFor={`${id}-app`}>App</FieldLabel>
                    <Select value={app} disabled={busy} onValueChange={(next) => setApp(next as DatingApp)}>
                      <SelectTrigger id={`${id}-app`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DATING_APPS.map((item) => (
                          <SelectItem key={item} value={item} disabled={!DATING_APP_WORDS[item].ready}>
                            {DATING_APP_WORDS[item].name}
                            {DATING_APP_WORDS[item].ready ? "" : ", coming"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            )}
          </DialogBody>
          <DialogFooter>
            {made ? (
              <Button type="button" onClick={close}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="button" disabled={busy} onClick={() => void create()}>
                  {busy ? <Loader2Icon className="animate-spin" /> : null}
                  Create profile
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

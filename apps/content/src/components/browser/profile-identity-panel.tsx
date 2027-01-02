import * as React from "react"
import { CheckIcon, ClockIcon, CpuIcon, FingerprintIcon, GlobeIcon, InfoIcon, LanguagesIcon, LaptopIcon, Loader2Icon, type LucideIcon, MonitorIcon, ScanEyeIcon, TypeIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { InlineError } from "@/components/ui/inline-error"
import {
  askForNewIdentity,
  getProfileErrorMessage,
  profileJob,
  type ProfileRow,
} from "@/lib/api/browser/profiles"
import { identityRows } from "@/lib/browser/wording"
import { formatDateTime } from "@/lib/format/format-time"
import type { SiteCheckLine } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The icon before each line of Its machine, by the line's name (`identityRows`). */
const IDENTITY_ICONS: Record<string, LucideIcon> = {
  "Operating system": LaptopIcon,
  Browser: GlobeIcon,
  Screen: MonitorIcon,
  "Graphics card": CpuIcon,
  Fonts: TypeIcon,
  Clock: ClockIcon,
  Language: LanguagesIcon,
}

/**
 * A profile's identity and what a website sees through it, in the Identity
 * tab of the profile's window.
 *
 * Both are read from the profile's row; nothing here calls a browser. The
 * check writes a job for the browser program and the row updates when it is
 * done, which the dashboard behind this window is already watching for.
 */
export function ProfileIdentityPanel({
  profile,
  onChanged,
}: {
  profile: ProfileRow
  onChanged: () => Promise<void>
}) {
  // Straight in the right panel's body, with no box of their own: the shell draws the first card of a
  // box at Panel cards → Opacity, so a box here made Its machine look like the panel's first.
  return (
    <>
      <IdentityCard profile={profile} onChanged={onChanged} />
      <SiteCheckCard profile={profile} onChanged={onChanged} />
    </>
  )
}

function IdentityCard({ profile, onChanged }: { profile: ProfileRow; onChanged: () => Promise<void> }) {
  // A new identity is asked for twice, inline, rather than in a window on top
  // of this one: it changes what every signed-in site sees.
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const seen = profile.identity?.seen

  async function renew() {
    setBusy(true)
    try {
      await askForNewIdentity(profile.id)
      setConfirming(false)
      await onChanged()
    } catch (error) {
      showErrorToast(getProfileErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PanelCard icon={<FingerprintIcon />} storageId="promo-profile-machine" title="Its machine">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm">
        {seen ? (
          <>
            <PropertyRows>
              {identityRows(seen).map((row) => {
                const Icon = IDENTITY_ICONS[row.label] ?? InfoIcon
                // A value cut short says the rest when it is pointed at.
                return <PropertyFact key={row.label} icon={<Icon />} label={row.label} value={row.value} />
              })}
            </PropertyRows>
            <p className="text-xs text-muted-foreground">
              Read from inside its browser {profile.identity?.seenAt ? formatDateTime(profile.identity.seenAt) : ""}.
              The same on every launch. The clock and the language follow the proxy&apos;s country.
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            Its identity is made on its first launch, and kept from then on.
          </p>
        )}

        {profile.identity?.renew ? (
          <p role="status" className="text-muted-foreground">
            A new identity is made the next time its browser opens.
            {profile.browser !== "stopped" ? " Its browser is open, so stop it and open it again." : ""}
          </p>
        ) : confirming ? (
          <div role="alert" className="grid gap-3 rounded-lg border bg-background p-3">
            <p>
              Every site this profile is signed in to will see a different machine: a new screen,
              graphics card and fonts. Sites notice that, and some sign the account out or ask
              for a check. The cookies stay.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                Keep this one
              </Button>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => void renew()}>
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Make a new identity
              </Button>
            </div>
          </div>
        ) : seen ? (
          <div>
            <Button type="button" variant="outline" size="sm" className="bg-background" onClick={() => setConfirming(true)}>
              Make a new identity
            </Button>
          </div>
        ) : null}
      </div>
    </PanelCard>
  )
}

const VERDICT_WORDS: Record<SiteCheckLine["verdict"], string> = {
  matches: "Matches",
  differs: "Does not match",
  noted: "Seen",
}

function VerdictIcon({ verdict }: { verdict: SiteCheckLine["verdict"] }) {
  if (verdict === "matches") return <CheckIcon className="size-4 shrink-0" aria-hidden />
  if (verdict === "differs") return <XIcon className="size-4 shrink-0 text-destructive" aria-hidden />
  return <InfoIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
}

function SiteCheckCard({ profile, onChanged }: { profile: ProfileRow; onChanged: () => Promise<void> }) {
  const [asking, setAsking] = React.useState(false)
  const checking = asking || profile.siteChecking
  const check = profile.siteCheck

  async function run() {
    setAsking(true)
    try {
      await profileJob(profile.id, "site_check")
      await onChanged()
    } catch (error) {
      showErrorToast(getProfileErrorMessage(error))
    } finally {
      setAsking(false)
    }
  }

  return (
    // "Site check", where "What a site sees" was cut to "What a site se…" in the narrowest panel (polish batch 14).
    <PanelCard icon={<ScanEyeIcon />} storageId="promo-profile-site-check" title="Site check">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm">
        <p className="text-muted-foreground">
          The proxy test proves the proxy works from the server. This reads what a website sees
          from inside the browser, and compares it with a proxy test taken at the same moment.
          It opens the browser if it is closed.
        </p>

        {check ? (
          <div className="grid gap-3">
            <ul className="grid gap-3">
              {check.lines.map((line) => (
                <li key={line.label} className="flex items-start gap-2">
                  <VerdictIcon verdict={line.verdict} />
                  <span className="min-w-0">
                    <span className="font-medium">{line.label}</span>
                    <span className="text-muted-foreground"> · {VERDICT_WORDS[line.verdict]}</span>
                    <span className="block text-muted-foreground">{line.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Checked {formatDateTime(check.checkedAt)}
              {check.proxy ? `, through ${check.proxy.name}` : ", with no proxy"}.
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">Not checked yet.</p>
        )}

        {profile.siteCheckError && !checking ? <InlineError>{profile.siteCheckError}</InlineError> : null}

        <div>
          <Button type="button" variant="outline" size="sm" className="bg-background" disabled={checking} onClick={() => void run()}>
            {checking ? <Loader2Icon className="animate-spin" /> : <ScanEyeIcon />}
            {checking ? "Checking" : "Check now"}
          </Button>
        </div>
      </div>
    </PanelCard>
  )
}

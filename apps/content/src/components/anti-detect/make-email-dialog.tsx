import * as React from "react"
import { Loader2Icon, PlusIcon, RotateCwIcon } from "lucide-react"

import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { countryName } from "@/lib/account-emails/mailbox"
import { EMAIL_PROVIDER_NAMES, EMAIL_PROVIDERS, isSignUpNetwork, providerNote, SIGN_UP_NETWORKS, type SignUpNetwork } from "@/lib/account-emails/tasks"
import { getProfileErrorMessage, profileJob, type ProfileRow } from "@/lib/api/browser/profiles"
import { checkProfile, mailboxErrorMessage, makeEmail, type ProfileCheck } from "@/lib/api/mailboxes"
import { GRADE_WORDS } from "@/lib/browser/proxy-quality"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The network picker's value for "not picked yet". */
const LATER = "later"

/**
 * Make an email (`workspace/docs/account-emails.md`, "Making an email"): the
 * profile and the provider, and what the check of that profile says before
 * anything opens. Good says nothing more, Watch and a clock or language that
 * is off are said in amber and stop nothing, and a refusal is said in red.
 * The button then opens the provider's own sign-up page in that profile.
 *
 * The list names each profile's proxy grade from its last test, and which hold
 * an email already. The check after a pick is the one that decides. With no
 * profile at all there is only the way to make one.
 *
 * Drawn only while it is open, so each opening starts afresh.
 */
export function MakeEmailDialog({
  profiles,
  withEmail,
  profileId,
  onClose,
  onNewProfile,
  onStarted,
}: {
  profiles: readonly Pick<ProfileRow, "id" | "name" | "proxy">[]
  /** The profiles an email was made on or seen signed in on. */
  withEmail: ReadonlySet<string>
  /** The profile it was started from, or none from the Emails list. */
  profileId?: string
  onClose: () => void
  /** Opens Profiles' New profile, when there is none to make an email in. */
  onNewProfile: () => void
  /** The sign-up page is on its way in this profile's browser. */
  onStarted: (profileId: string) => void
}) {
  const [picked, setPicked] = React.useState(profileId ?? "")
  const [provider, setProvider] = React.useState<(typeof EMAIL_PROVIDERS)[number]>("gmail")
  const [network, setNetwork] = React.useState<SignUpNetwork | typeof LATER>(LATER)
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [restarting, setRestarting] = React.useState(false)
  const [restarted, setRestarted] = React.useState(false)
  const [tries, setTries] = React.useState(0)
  // Kept with what it was asked for, so one profile's answer never shows for another.
  const asking = `${picked}|${tries}`
  const [answer, setAnswer] = React.useState<{ asked: string; check: ProfileCheck | null; error: string | null } | null>(null)
  const current = answer?.asked === asking ? answer : null

  React.useEffect(() => {
    if (!picked) return
    let live = true
    checkProfile(picked).then(
      (check) => live && setAnswer({ asked: asking, check, error: null }),
      (failure: unknown) => live && setAnswer({ asked: asking, check: null, error: mailboxErrorMessage(failure) })
    )
    return () => {
      live = false
    }
  }, [asking, picked])

  async function start() {
    if (!picked) {
      setInvalid(true)
      showErrorToast("Pick the browser profile to make it in.")
      return
    }
    if (current?.check?.refusal) {
      showErrorToast(current.check.refusal)
      return
    }
    setBusy(true)
    try {
      await makeEmail({ profileId: picked, provider, ...(network === LATER ? {} : { network }) })
      onStarted(picked)
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function restart() {
    setRestarting(true)
    try {
      await profileJob(picked, "restart")
      setRestarted(true)
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    } finally {
      setRestarting(false)
    }
  }

  const note = network === LATER ? null : providerNote(network)

  if (!profiles.length) {
    return (
      <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Make an email</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>Make a browser profile first. The email is made in the profile&apos;s own browser, through its proxy.</DialogDescription>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={onNewProfile}>
              <PlusIcon />
              New profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? undefined : onClose())}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Make an email</DialogTitle>
          <DialogDescription>
            The sign-up page opens in the profile&apos;s own browser, through its proxy. You fill it in, and Content keeps the address with that profile.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void start()
          }}
        >
          <DialogBody>
            <div className="grid gap-6">
              <Card size="sm">
                <CardHeader>
                  <CardTitle>The email</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="make-email-profile">Browser profile</Label>
                    <Select
                      value={picked}
                      onValueChange={(value) => {
                        setPicked(value)
                        setInvalid(false)
                        setRestarted(false)
                      }}
                    >
                      <SelectTrigger id="make-email-profile" aria-invalid={invalid || undefined} className="w-full sm:w-fit sm:min-w-64">
                        <SelectValue placeholder="Pick a profile" />
                      </SelectTrigger>
                      <SelectContent>
                        {profiles.map((profile) => (
                          <SelectItem key={profile.id} value={profile.id}>
                            {profile.name}
                            <span className="text-muted-foreground"> · {profileFacts(profile, withEmail.has(profile.id))}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="make-email-network">Network it is for</Label>
                    <Select value={network} onValueChange={(value) => setNetwork(isSignUpNetwork(value) ? value : LATER)}>
                      <SelectTrigger id="make-email-network" className="w-full sm:w-fit sm:min-w-64">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={LATER}>Pick after it is saved</SelectItem>
                        {SIGN_UP_NETWORKS.map((one) => (
                          <SelectItem key={one} value={one}>
                            {NETWORK_NAMES[one]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="make-email-provider">Provider</Label>
                    <Select value={provider} onValueChange={(value) => setProvider(value === "outlook" ? "outlook" : "gmail")}>
                      <SelectTrigger id="make-email-provider" className="w-full sm:w-fit sm:min-w-64">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EMAIL_PROVIDERS.map((one) => (
                          <SelectItem key={one} value={one}>
                            {EMAIL_PROVIDER_NAMES[one]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {note ? <p className="text-sm text-muted-foreground">{note}.</p> : null}
                  </div>
                </CardContent>
              </Card>
              {picked ? (
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>The profile&apos;s proxy</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    {!current ? (
                      <LoadingRow label="Checking the profile's proxy" />
                    ) : current.error ? (
                      <ErrorRow message={current.error} onRetry={() => setTries((count) => count + 1)} />
                    ) : current.check ? (
                      <CheckFacts check={current.check} restarting={restarting} restarted={restarted} onRestart={() => void restart()} />
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Open the sign-up page
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Good · Has an email": its proxy's grade as last tested, and whether it holds a mailbox. */
function profileFacts(profile: Pick<ProfileRow, "proxy">, hasEmail: boolean): string {
  const grade = !profile.proxy ? "No proxy" : profile.proxy.grade ? GRADE_WORDS[profile.proxy.grade] : "Not checked"
  return hasEmail ? `${grade} · Has an email` : grade
}

function CheckFacts({ check, restarting, restarted, onRestart }: { check: ProfileCheck; restarting: boolean; restarted: boolean; onRestart: () => void }) {
  return (
    <>
      {check.proxy ? (
        <DetailRows>
          <DetailRow label="Proxy" value={check.proxy.name} />
          <DetailRow label="Comes out in" value={check.proxy.country ? countryName(check.proxy.country) : "Not known yet"} />
          <DetailRow label="Address" value={check.proxy.ip || "Not known yet"} />
          <DetailRow label="Grade" value={<ProxyGradeBadge grade={check.proxy.grade} />} />
        </DetailRows>
      ) : null}
      {check.refusal ? <p className="text-sm text-destructive">{check.refusal}</p> : null}
      {check.notes.map((line) => (
        <p key={line} className="text-sm text-amber-600 dark:text-amber-400">
          {line}
        </p>
      ))}
      {check.offCountry.length ? (
        restarted ? (
          <p className="text-sm text-muted-foreground">The browser is restarting. It comes back on the proxy&apos;s own clock and language.</p>
        ) : (
          <>
            {check.offCountry.map((line) => (
              <p key={line} className="text-sm text-amber-600 dark:text-amber-400">
                {line}
              </p>
            ))}
            <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={restarting} onClick={onRestart}>
              {restarting ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
              Restart the browser
            </Button>
          </>
        )
      ) : null}
    </>
  )
}

import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import {
  getMemberErrorMessage,
  showNameOnLists,
  switchMemberEmail,
  type MemberEmail,
  type MemberEmailSwitch,
  type MyProfileChoices,
} from "@/lib/api/my-dashboard/member"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"

const EMAILS: Record<MemberEmail, { label: string; line: string }> = {
  newsletter: { label: "The newsletter", line: "The site's own news, sent to everybody on its list." },
  follows: { label: "Deals at places you follow", line: "One email a day at most, when a place you follow has a new deal." },
  "saved-properties": {
    label: "Changes to properties you saved",
    line: "A price drop, a new open house, and when it is sold or rented.",
  },
  "member-deals": { label: "Members-only deals", line: "One email a day at most, when there is a new one for paying members." },
  automated: { label: "Tips and reminders", line: "Emails the site sends by itself, such as a welcome." },
}

/** Every email the site sends this member, each with its switch (task directory/52, Part 8). */
export function MemberEmailsCard({ choices }: { choices: MyProfileChoices }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Emails you get</CardTitle>
        <CardDescription>
          From {choices.siteName}. An answer to something you sent, a receipt and a sign-in link always come.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {choices.switches.map((each) => (
          <EmailSwitch key={each.email} email={each} />
        ))}
        {choices.alerts ? (
          <p className="text-sm text-muted-foreground">
            You also have {choices.alerts} real estate {plural(choices.alerts, "alert")}.{" "}
            <Link to="/my/saved" className={`rounded-sm font-medium text-foreground underline-offset-4 hover:underline ${focusRing}`}>
              Change them on Saved
            </Link>
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function EmailSwitch({ email: { email, on, refused } }: { email: MemberEmailSwitch }) {
  const router = useRouter()
  const [shown, setShown] = React.useState(on)
  const [confirmSent, setConfirmSent] = React.useState(false)
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  const { label, line } = EMAILS[email]
  const id = `email-${email}`
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-2">
        {/* An address the newsletter cannot reach has no switch that would do anything. */}
        {refused ? null : (
          <Switch
            id={id}
            checked={shown}
            disabled={busy}
            aria-describedby={`${id}-line`}
            onCheckedChange={(next) =>
              void run(async () => {
                const answer = await switchMemberEmail(email, next)
                setConfirmSent(answer.confirmSent)
                if (!answer.confirmSent) setShown(next)
                await router.invalidate()
              })
            }
          />
        )}
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
      </div>
      <p id={`${id}-line`} role={confirmSent ? "status" : undefined} className="text-xs text-muted-foreground">
        {refused
          ? "Our last email to your address came back, so it is off."
          : confirmSent
            ? "We sent you an email. Click the link in it, and the newsletter starts."
            : line}
      </p>
    </div>
  )
}

/** Whose lists they are, on the page a member shares (task directory/52, Part 40). Off until they switch it on. */
export function NameOnListsCard({ on, profileUrl }: { on: boolean; profileUrl: string }) {
  const [shown, setShown] = React.useState(on)
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your public lists</CardTitle>
        <CardDescription>
          Each list you make public on Saved is on{" "}
          <Link to={profileUrl} className={`rounded-sm font-medium text-foreground underline-offset-4 hover:underline ${focusRing}`}>
            your lists page
          </Link>
          , for anybody with its link.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1">
        <div className="flex items-center gap-2">
          <Switch
            id="name-on-lists"
            checked={shown}
            disabled={busy}
            aria-describedby="name-on-lists-line"
            onCheckedChange={(next) =>
              void run(async () => {
                await showNameOnLists(next)
                setShown(next)
              })
            }
          />
          <label htmlFor="name-on-lists" className="text-sm font-medium">
            Show my name and photo on it
          </label>
        </div>
        <p id="name-on-lists-line" className="text-xs text-muted-foreground">
          While this is off, the page names nobody.
        </p>
      </CardContent>
    </Card>
  )
}

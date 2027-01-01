import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import {
  inviteManyToTeam,
  inviteToTeam,
  type InviteOutcome,
  type SentInvite,
} from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { INVITE_BATCH, inviteAddresses } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"

/**
 * Invites one person, or up to 20 pasted at once, by email. Each becomes an
 * employee on the team at once and gets the "Set your password" email, whose
 * link works once and signs them in. One address says plainly whether the
 * email went out; several show what happened to each address.
 */
export function InviteView({ back, onLeave, onClose }: ActionView) {
  const teamId = useTeamId()
  const router = useRouter()
  const [text, setText] = React.useState("")
  const [wrong, setWrong] = React.useState<string | null>(null)
  const [sent, setSent] = React.useState<{ email: string; invite: SentInvite } | null>(null)
  const [outcomes, setOutcomes] = React.useState<InviteOutcome[] | null>(null)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const count = inviteAddresses(text).length

  async function send() {
    const emails = inviteAddresses(text)
    if (emails.length === 0 || (emails.length === 1 && !/^\S+@\S+\.\S+$/.test(emails[0]))) {
      return setWrong("That doesn't look like an email address.")
    }
    if (emails.length > INVITE_BATCH) {
      return setWrong(`That's ${emails.length} addresses. One send takes at most ${INVITE_BATCH}.`)
    }
    const ok = await run(async () => {
      if (emails.length === 1) setSent({ email: emails[0], invite: await inviteToTeam({ email: emails[0] }, teamId) })
      else setOutcomes(await inviteManyToTeam({ emails }, teamId))
    })
    if (ok) await router.invalidate()
  }

  if (sent) return <InviteSentView title="Invite sent" {...sent} back={back} onLeave={onLeave} onClose={onClose} />
  if (outcomes) {
    return (
      <DropdownView
        back={back}
        title={inviteResultTitle(outcomes)}
        onLeave={onLeave}
        footer={
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        }
      >
        <InviteOutcomes outcomes={outcomes} />
      </DropdownView>
    )
  }
  return (
    <DropdownView
      back={back}
      title="Invite people"
      tip="Each person joins the team as an employee straight away. Their email has a link to set their password, which signs them in on My dashboard."
      dirty={Boolean(text.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void send()}
      footer={<FormButtons submitLabel={count > 1 ? `Send ${count} invites` : "Send invite"} busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="invite-email"
          hint={`One address, or up to ${INVITE_BATCH} on separate lines or with commas between them.`}
        >
          Email addresses
        </FieldLabel>
        <Textarea
          id="invite-email"
          rows={1}
          value={text}
          autoComplete="off"
          autoFocus
          aria-invalid={wrong ? true : undefined}
          aria-describedby={wrong ? "invite-wrong" : undefined}
          onChange={(event) => {
            setText(event.target.value)
            setWrong(null)
          }}
        />
        {wrong ? (
          <p id="invite-wrong" role="alert" className="text-sm text-destructive">
            {wrong}
          </p>
        ) : null}
      </div>
    </DropdownView>
  )
}

function inviteResultTitle(outcomes: InviteOutcome[]) {
  const sent = outcomes.filter((outcome) => outcome.result === "sent").length
  return sent === outcomes.length
    ? `${sent} invites sent`
    : `${sent} of ${outcomes.length} invites sent`
}

const OUTCOME_TEXT: Record<Exclude<InviteOutcome["result"], "sent">, string> = {
  on_team: "Already on a team",
  not_an_employee: "That email belongs to an account that isn't an employee",
  not_an_email: "Not an email address",
  too_many: "Not sent, because too many invites went out. Try this one again later.",
  not_sent: "The email couldn't be sent. Try again.",
}

/** What happened to each address of a send with several. */
function InviteOutcomes({ outcomes }: { outcomes: InviteOutcome[] }) {
  return (
    <ul className="grid gap-3">
      {outcomes.map((outcome) => (
        <li key={outcome.email} className="grid min-w-0 gap-0.5">
          <span className="text-sm font-medium break-all">{outcome.email}</span>
          <span
            className={
              outcome.result === "sent" || outcome.result === "on_team"
                ? "text-xs text-muted-foreground"
                : "text-xs text-destructive"
            }
          >
            {outcome.result === "sent"
              ? outcome.sent.emailed
                ? "On the team, and emailed"
                : "On the team. Email is switched off here, so the link went to the server log."
              : OUTCOME_TEXT[outcome.result]}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Whether the "Set your password" email went out, after an invite and after
 * Resend. There is no link to copy: it signs whoever opens it into the
 * account, so it only ever travels by email.
 */
export function InviteSentView({
  title,
  email,
  invite,
  back,
  onLeave,
  onClose,
}: ActionView & { title: string; email: string; invite: SentInvite }) {
  return (
    <DropdownView
      back={back}
      title={title}
      onLeave={onLeave}
      footer={
        <Button type="button" size="sm" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p className="text-sm font-medium break-words">{invite.emailed ? `Emailed to ${email}` : "Email is switched off here"}</p>
      <p className="text-sm text-muted-foreground">
        {invite.emailed
          ? "They're on the team now. The link in the email sets their password and works once. If it runs out, send it again from Members."
          : "They're on the team now, but no email went out, so the link to set their password is in the server log. Set up email in Settings → Email."}
      </p>
    </DropdownView>
  )
}

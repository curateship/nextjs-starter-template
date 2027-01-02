import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { JoinToUnlock } from "@/components/promotions/public/members-only"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  claimTheDeal,
  getClaimErrorMessage,
  type ClaimAnswer,
} from "@/lib/api/promotions/claims"
import type { ClaimBox as ClaimBoxState } from "@/lib/api/promotions/public"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  SIGN_UP_EMAIL_MAX,
  SIGN_UP_NAME_MAX,
  SIGN_UP_TRAP,
  signUpProblems,
} from "@/lib/events/sign-up-fields"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { claimsLeftText } from "@/lib/promotions/claim-fields"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The deal page's claim box: a name and an email, no account. It shows the
 * places left, "All claimed" once they are gone, and "Claims have closed" once
 * the deal is over. The counts come from the server on every visit.
 *
 * A first claim shows its code here once, and it is emailed too. Claiming
 * again with the same email shows no code: it goes to that email again, so
 * typing somebody else's email gets nobody their code.
 */
export function ClaimBox({
  promotionId,
  box,
  member,
}: {
  promotionId: string
  box: ClaimBoxState
  /** A paying member of the site. A members-only deal's form is theirs alone. */
  member: boolean
}) {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [trap, setTrap] = React.useState("")
  const me = useKnownVisitor((who) => {
    setName((was) => was || who.name)
    setEmail((was) => was || who.email)
  })
  const boxes = useLeftBoxes<"name" | "email">()
  const [sending, setSending] = React.useState(false)
  const [done, setDone] = React.useState<Extract<ClaimAnswer, { done: true }> | null>(null)

  const wrong = signUpProblems({ name, email })
  const problems = boxes.shown(wrong)

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`deal-claim-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const result = await claimTheDeal({ promotionId, name, email, trap })
      if (result.done) {
        setDone(result)
      } else {
        showErrorToast(result.problem)
      }
      // The places left, read again now that one is taken or the box is stale.
      void router.invalidate()
    } catch (error) {
      showErrorToast(getClaimErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  const left = claimsLeftText(box)
  const status = done
    ? done.code
      ? done.emailed
        ? `It's yours, ${name.trim()}. We've emailed the code to you too.`
        : `It's yours, ${name.trim()}. We couldn't email the code, so keep it from here.`
      : done.emailed
        ? "This email already has a code for this deal. We've sent it to that email again."
        : "This email already has a code for this deal, but we couldn't email it again. Please try later."
    : box.closed
      ? "Claims have closed. This deal is over."
      : box.full
        ? "Every place is taken."
        : (left ?? "Free. Claim it with your name and email.")

  return (
    <section
      aria-labelledby="deal-claim-title"
      className="-mx-4 grid gap-3 border-y px-4 py-4"
    >
      <div className="grid gap-1">
        <h2 id="deal-claim-title" className="text-base font-semibold">
          {box.full && !done && !box.closed ? "All claimed" : "Claim this deal"}
        </h2>
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      </div>

      {done?.code ? (
        <div className="grid w-fit max-w-full gap-2">
          {/* The same box Show code draws, with the same Copy button. */}
          <div className="flex flex-wrap items-center gap-3 rounded-md border px-4 py-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-xs text-muted-foreground">Your code</span>
              <span className="font-mono text-lg font-semibold break-all select-all">
                {done.code}
              </span>
            </div>
            <CopyCodeButton code={done.code} />
          </div>
          {/* The same page the email links to: the code with a QR for the
              counter to scan. The link holds the code and nothing else. */}
          <Link
            to="/deals/code/$code"
            params={{ code: done.code }}
            className={`w-fit rounded-sm text-sm underline-offset-4 hover:underline ${focusRing}`}
          >
            Show it at the counter
          </Link>
        </div>
      ) : null}

      {done || box.closed || box.full ? null : box.membersOnly && !member ? (
        <JoinToUnlock />
      ) : (
        <form
          className="relative grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {/* A box no person sees or reaches. A bot fills every box it finds,
              and the server throws away anything that arrives with this one
              filled. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden"
          >
            <label htmlFor="deal-claim-trap">Leave this empty</label>
            <input
              id="deal-claim-trap"
              name={SIGN_UP_TRAP}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
            />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="deal-claim-name">Name</FieldLabel>
            <Input
              id="deal-claim-name"
              autoComplete="name"
              maxLength={SIGN_UP_NAME_MAX}
              value={name}
              disabled={sending}
              aria-invalid={Boolean(problems.name)}
              aria-describedby={problems.name ? "deal-claim-name-problem" : undefined}
              onBlur={() => boxes.leave("name")}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldProblem id="deal-claim-name" problem={problems.name ?? null} />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="deal-claim-email">Email</FieldLabel>
            <Input
              id="deal-claim-email"
              type="email"
              autoComplete="email"
              maxLength={SIGN_UP_EMAIL_MAX}
              value={email}
              disabled={sending}
              aria-invalid={Boolean(problems.email)}
              aria-describedby={problems.email ? "deal-claim-email-problem" : undefined}
              onBlur={() => boxes.leave("email")}
              onChange={(event) => setEmail(event.target.value)}
            />
            <FieldProblem id="deal-claim-email" problem={problems.email ?? null} />
            <OtherEmailNote who={me} email={email} />
          </div>
          <Button type="submit" disabled={sending} className="w-fit">
            {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Claim it
          </Button>
        </form>
      )}
    </section>
  )
}

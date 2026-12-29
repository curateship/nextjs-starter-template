import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  Building2Icon,
  Loader2Icon,
} from "lucide-react"

import { ClaimedBadge } from "@/components/directory/public/claimed-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import { focusRing } from "@/lib/layout/focus-ring"
import { CLAIM_MESSAGE_MAX } from "@/lib/directory/field-lengths"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  getClaimErrorMessage,
  loadMyUnconfirmedClaim,
  sendClaimLinkAgain,
  submitClaim,
} from "@/lib/api/directory/claims"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import type { PublicClaimState } from "@/lib/api/directory/public"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * "Is this your business?" on a listing's page, and the window behind it.
 *
 * Four things can be true when somebody reads a listing, and each gets its own
 * answer rather than one control that means different things:
 *
 * - the site does not offer claiming — nothing is drawn at all;
 * - somebody already looks after it — the claimed mark, and no way to ask;
 * - this reader has already asked — where their own request stands;
 * - nobody has — the button.
 *
 * A signed-out reader is sent to sign in rather than being shown a form that
 * would refuse them at the end. Claiming needs an account because an approved
 * claim hands somebody the ability to change a public page.
 */
export function ClaimButton({
  listingId,
  listingSlug,
  listingTitle,
  claim,
  startOpen = false,
  asRow = false,
}: {
  listingId: string
  /** For the come-back-here address on the sign-in link. */
  listingSlug: string
  listingTitle: string
  claim: PublicClaimState
  /** Outreach links land with the form open after sign-in. */
  startOpen?: boolean
  /**
   * Drawn as the last line of the listing's card of links rather than as a
   * button of its own. Same five answers either way; only the shape changes.
   */
  asRow?: boolean
}) {
  const [open, setOpen] = React.useState(startOpen && claim.signedIn)
  const [sent, setSent] = React.useState(false)
  const messageClass = asRow
    ? `${LISTING_ROW_CLASS} text-muted-foreground`
    : "text-xs text-muted-foreground"
  const rowLinkClass = `${LISTING_ROW_CLASS} hover:bg-accent/40 ${focusRing}`

  if (!claim.enabled) return null

  if (claim.claimed) {
    return (
      <div
        className={
          asRow
            ? `${LISTING_ROW_CLASS} flex-wrap text-muted-foreground`
            : "flex flex-wrap items-center gap-2"
        }
      >
        <ClaimedBadge />
        <span className="text-xs text-muted-foreground">
          {claim.mine === "approved"
            ? claim.approvedMessage
            : "The business itself keeps this page up to date."}
        </span>
      </div>
    )
  }

  if (sent || claim.mine === "pending_verification") {
    return (
      <WaitingForLink listingId={listingId} listingTitle={listingTitle} asRow={asRow} messageClass={messageClass} />
    )
  }

  if (claim.mine === "pending_review") {
    return <p className={messageClass}>{claim.pendingMessage}</p>
  }

  if (!claim.signedIn) {
    // Comes back here afterwards, so signing in does not lose the page they
    // were reading.
    const redirect = {
      redirect: `/directory/${listingSlug}${startOpen ? "?claim=start" : ""}`,
    }
    return asRow ? (
      <Link to="/login" search={redirect} className={rowLinkClass}>
        <Building2Icon className="size-4 shrink-0" aria-hidden="true" />
        {claim.buttonLabel}
      </Link>
    ) : (
      <Button asChild variant="outline">
        <Link to="/login" search={redirect}>
          {claim.buttonLabel}
        </Link>
      </Button>
    )
  }

  return (
    <>
      {asRow ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`${rowLinkClass} w-full text-left`}
        >
          <Building2Icon className="size-4 shrink-0" aria-hidden="true" />
          {claim.buttonLabel}
        </button>
      ) : (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          {claim.buttonLabel}
        </Button>
      )}
      <ClaimDialog
        open={open}
        listingId={listingId}
        listingTitle={listingTitle}
        onClose={() => setOpen(false)}
        onSent={() => {
          setOpen(false)
          setSent(true)
        }}
      />
    </>
  )
}

/**
 * A claim whose email nobody has confirmed yet, and the two ways out of a
 * lost or mistyped one (task polish/38, Part 1): the link again, or another
 * address. Both stop the link sent before.
 */
function WaitingForLink({
  listingId,
  listingTitle,
  asRow,
  messageClass,
}: {
  listingId: string
  listingTitle: string
  asRow: boolean
  messageClass: string
}) {
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const [typed, setTyped] = React.useState<ClaimValues | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastTyped = useLastValue(typed)
  const [run, busy] = useAsyncAction(getClaimErrorMessage)
  return (
    <div className={asRow ? `${messageClass} flex-wrap` : "grid gap-2"}>
      <p className={asRow ? "basis-full" : messageClass}>
        Check your email for a link confirming the address. Nobody looks at the request until you click it.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-foreground">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setSentTo(null)
              setSentTo((await sendClaimLinkAgain({ listingId })).sentTo)
            })
          }
        >
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          Send it again
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const mine = await loadMyUnconfirmedClaim(listingId)
              if (!mine) throw new Error("That request is already confirmed, or is gone. Reload the page to see where it stands.")
              setTyped(mine)
            })
          }
        >
          Use another email
        </Button>
        <p role="status" className="text-xs text-muted-foreground">
          {sentTo ? `Sent again to ${sentTo}. Earlier links no longer work.` : null}
        </p>
      </div>
      <ClaimDialog
        open={typed !== null}
        listingId={listingId}
        listingTitle={listingTitle}
        replacing={lastTyped}
        onClose={() => setTyped(null)}
        onSent={(email) => {
          setTyped(null)
          setSentTo(email)
        }}
      />
    </div>
  )
}

type ClaimValues = {
  contactEmail: string
  claimantName: string
  roleTitle: string
  phone: string
  proofUrl: string
  message: string
}

const EMPTY_CLAIM: ClaimValues = { contactEmail: "", claimantName: "", roleTitle: "", phone: "", proofUrl: "", message: "" }

function ClaimDialog({
  open,
  listingId,
  listingTitle,
  replacing = null,
  onClose,
  onSent,
}: {
  open: boolean
  listingId: string
  listingTitle: string
  /** The unconfirmed claim this one takes the place of, which fills the boxes. */
  replacing?: ClaimValues | null
  onClose: () => void
  onSent: (email: string) => void
}) {
  const [values, setValues] = React.useState(EMPTY_CLAIM)
  /** What the boxes opened with, so closing asks only when something was typed. */
  const [opened, setOpened] = React.useState(EMPTY_CLAIM)
  const [sending, setSending] = React.useState(false)
  const boxes = useLeftBoxes<"email" | "name">()
  const { contactEmail, claimantName, roleTitle, phone, proofUrl, message } = values
  const set = (box: keyof ClaimValues) => (words: string) => setValues((was) => ({ ...was, [box]: words }))

  const [openedFor, setOpenedFor] = React.useState<string | null>(null)
  const key = open ? listingId : null
  if (openedFor !== key) {
    setOpenedFor(key)
    // Left as it is while the window closes.
    if (open) {
      setValues(replacing ?? EMPTY_CLAIM)
      setOpened(replacing ?? EMPTY_CLAIM)
      boxes.startAgain()
    }
  }

  const email = contactEmail.trim()
  const wrong: Partial<Record<"email" | "name", string>> = {
    ...(!email
      ? { email: "An email is needed, so we can check it is yours." }
      : looksLikeEmail(email)
        ? {}
        : { email: "That does not look like an email address." }),
    ...(claimantName.trim() ? {} : { name: "Your name is needed." }),
  }
  const problems = boxes.shown(wrong)

  const dirty = (Object.keys(values) as (keyof ClaimValues)[]).some((box) => values[box].trim() !== opened[box].trim())

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`claim-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      if (replacing) {
        onSent((await sendClaimLinkAgain({ listingId, change: values })).sentTo)
      } else {
        await submitClaim({ listingId, ...values })
        onSent(email)
      }
    } catch (error) {
      // The server's own words: they are sentences somebody can act on —
      // "Somebody already looks after this listing" — not codes.
      showErrorToast(getClaimErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={sending} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            {/* The name lives in the line under the title: a long one in the
                title ran under the close button on a phone, which is why the
                report and message windows took it out too. */}
            <DialogTitle>Claim this business</DialogTitle>
            <DialogDescription>
              {replacing
                ? `For ${listingTitle}. We email a new link to the address you give, and the one we sent before stops working.`
                : `For ${listingTitle}. We email the address you give to check it is yours, then somebody reads the request by hand.`}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>About you</CardTitle>
                <CardDescription>
                  An address at the business's own domain is checked fastest,
                  but any address you can receive email at will do.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <ClaimField
                  id="claim-email"
                  label="Business email"
                  type="email"
                  autoComplete="email"
                  max={255}
                  value={contactEmail}
                  onChange={set("contactEmail")}
                  disabled={sending}
                  problem={problems.email}
                  onBlur={() => boxes.leave("email")}
                />
                <ClaimField
                  id="claim-name"
                  label="Your name"
                  autoComplete="name"
                  max={200}
                  value={claimantName}
                  onChange={set("claimantName")}
                  disabled={sending}
                  problem={problems.name}
                  onBlur={() => boxes.leave("name")}
                />
                <ClaimField
                  id="claim-role"
                  label="Your role at the business (optional)"
                  placeholder="Owner"
                  max={120}
                  value={roleTitle}
                  onChange={set("roleTitle")}
                  disabled={sending}
                />
                <ClaimField
                  id="claim-phone"
                  label="Phone (optional)"
                  type="tel"
                  autoComplete="tel"
                  max={60}
                  value={phone}
                  onChange={set("phone")}
                  disabled={sending}
                />
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>Anything that helps</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <ClaimField
                  id="claim-proof"
                  label="Link (optional)"
                  hint="A page naming you, such as your own site's about page or a profile."
                  type="url"
                  placeholder="https://"
                  max={2000}
                  value={proofUrl}
                  onChange={set("proofUrl")}
                  disabled={sending}
                />
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="claim-message">Message (optional)</FieldLabel>
                    <CharacterCount value={message} max={CLAIM_MESSAGE_MAX} />
                  </div>
                  <Textarea
                    id="claim-message"
                    rows={1}
                    maxLength={CLAIM_MESSAGE_MAX}
                    value={message}
                    disabled={sending}
                    onChange={(event) => set("message")(event.target.value)}
                  />
                </div>
              </CardContent>
            </Card>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={sending}
              onClick={requestClose}
            >
              Cancel
            </Button>
            {/* Kept enabled: the server says what is wrong in a sentence, and a
                button that greys itself out never says why. */}
            <Button
              type="button"
              disabled={sending}
              onClick={() => void send()}
            >
              {sending ? <Loader2Icon className="animate-spin" /> : null}
              {replacing ? "Send a new link" : "Send my request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/**
 * One box of the claim window: its label, how much of its cap is used, and
 * what is wrong with it once it has been left. The caps are the server's own
 * (`lib/api/directory/claims.ts`), so a long paste stops at the box instead of
 * coming back as the validator's words.
 */
function ClaimField({
  id,
  label,
  hint,
  max,
  value,
  onChange,
  problem = null,
  onBlur,
  ...input
}: {
  id: string
  label: string
  hint?: string
  max: number
  value: string
  onChange: (value: string) => void
  problem?: string | null
  onBlur?: () => void
  type?: string
  autoComplete?: string
  placeholder?: string
  disabled: boolean
}) {
  return (
    <div className="relative grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id} hint={hint}>
          {label}
        </FieldLabel>
        <CharacterCount value={value} max={max} />
      </div>
      <Input
        id={id}
        maxLength={max}
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      <FieldProblem id={id} problem={problem} />
    </div>
  )
}

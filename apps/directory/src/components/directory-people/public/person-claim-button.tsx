import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { Loader2Icon, UserRoundCheckIcon } from "lucide-react"

import { FormTextField } from "@/components/directory/public/form-text-field"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Textarea } from "@/components/ui/textarea"
import {
  claimThroughListing,
  getPersonClaimErrorMessage,
  loadMyUnconfirmedPersonClaim,
  sendPersonClaimLinkAgain,
  submitPersonClaim,
} from "@/lib/api/directory-people/claims"
import type { PublicPerson } from "@/lib/api/directory-people/public"
import { CLAIM_MESSAGE_MAX } from "@/lib/directory/field-lengths"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import type { PersonClaimDoor } from "@/lib/directory-people/person-owner"
import { PERSON_EMAIL_MAX, PERSON_LINK_MAX } from "@/lib/directory-people/person-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { focusRing } from "@/lib/layout/focus-ring"
import { dismissErrorToast } from "@/lib/toast/error-toast"

type Who = Pick<PublicPerson, "id" | "slug" | "shortName">

const quietRow = `${LISTING_ROW_CLASS} text-muted-foreground`
const linkRow = `${LISTING_ROW_CLASS} w-full text-left hover:bg-accent/40 ${focusRing}`

/**
 * "Is this you?", a line of the narrow card on a person's page (task
 * people/01, Parts 49 and 51), with one answer for each way things stand:
 *
 * - somebody else looks after the page: nothing, because the tick says so;
 * - the reader does: the way to their business dashboard;
 * - they have asked: where it stands;
 * - signed out: the way to sign in and come back;
 * - they look after a listing this person works at: "This is me", with no
 *   second email to prove;
 * - anybody else: the form.
 */
export function PersonClaimButton({ person, door, startOpen = false }: { person: Who; door: PersonClaimDoor; startOpen?: boolean }) {
  const [open, setOpen] = React.useState(startOpen && door.signedIn && !door.through)
  const [sent, setSent] = React.useState(false)

  if (door.mine === "approved") {
    return (
      <Link to="/my/business/people" search={{}} className={linkRow}>
        <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
        You look after this page
      </Link>
    )
  }
  if (door.claimed) return null
  if (door.mine === "pending_review") {
    return <p className={quietRow}>You asked to look after this page. Somebody is checking it by hand.</p>
  }
  if (sent || door.mine === "pending_verification") return <WaitingForLink person={person} />
  if (!door.signedIn) {
    return (
      <Link to="/login" search={{ redirect: `/people/${person.slug}?claim=start` }} className={linkRow}>
        <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
        Is this you?
      </Link>
    )
  }
  if (door.through) return <ThisIsMe person={person} listing={door.through} startOpen={startOpen} />
  return (
    <>
      <button type="button" className={linkRow} onClick={() => setOpen(true)}>
        <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
        Is this you?
      </button>
      <ClaimDialog
        open={open}
        person={person}
        onClose={() => setOpen(false)}
        onSent={() => {
          setOpen(false)
          setSent(true)
        }}
      />
    </>
  )
}

function ThisIsMe({ person, listing, startOpen }: { person: Who; listing: { id: string; title: string }; startOpen: boolean }) {
  const [asking, setAsking] = React.useState(startOpen)
  return (
    <>
      <button type="button" className={linkRow} onClick={() => setAsking(true)}>
        <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
        This is me
      </button>
      <ThisIsMeQuestion person={{ id: person.id, name: person.shortName }} listing={listing} open={asking} onClose={() => setAsking(false)} />
    </>
  )
}

/** The yes behind "This is me", here and on the business dashboard (Part 51). An admin still answers it. */
export function ThisIsMeQuestion({
  person,
  listing,
  open,
  onClose,
}: {
  person: { id: string; name: string }
  listing: { id: string; title: string }
  open: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getPersonClaimErrorMessage)
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={<WrappedTitle>Are you {person.name}?</WrappedTitle>}
      description={`You look after ${listing.title}, so there is no email to confirm. The site's admin checks it, and is told that listing is yours.`}
      confirmLabel="This is me"
      destructive={false}
      loading={busy}
      onConfirm={() =>
        void run(async () => {
          await claimThroughListing({ personId: person.id, listingId: listing.id })
          await router.invalidate()
          onClose()
        })
      }
    />
  )
}

/** A claim whose email isn't confirmed yet: the link again, or another address. Both stop the link sent before. */
function WaitingForLink({ person }: { person: Who }) {
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const [typed, setTyped] = React.useState<Typed | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastTyped = useLastValue(typed)
  const [run, busy] = useAsyncAction(getPersonClaimErrorMessage)
  return (
    <div className={`${quietRow} flex-wrap`}>
      <p className="basis-full">Check your email for a link confirming the address. Nobody looks at your request until you click it.</p>
      <div className="flex flex-wrap items-center gap-2 text-foreground">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setSentTo(null)
              setSentTo((await sendPersonClaimLinkAgain(person.id)).sentTo)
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
              const mine = await loadMyUnconfirmedPersonClaim(person.id)
              if (!mine) throw new Error("That request is already confirmed, or is gone. Reload the page to see where it stands.")
              setTyped({ ...EMPTY, ...mine })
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
        person={person}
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

type Typed = { contactEmail: string; proofUrl: string; message: string }

const EMPTY: Typed = { contactEmail: "", proofUrl: "", message: "" }

function ClaimDialog({
  open,
  person,
  replacing = null,
  onClose,
  onSent,
}: {
  open: boolean
  person: Who
  /** The unconfirmed claim this one takes the place of, which fills the boxes. */
  replacing?: Typed | null
  onClose: () => void
  onSent: (email: string) => void
}) {
  const start = replacing ?? EMPTY
  const [typed, setTyped] = React.useState(start)
  const [run, busy] = useAsyncAction(getPersonClaimErrorMessage)
  const boxes = useLeftBoxes<"email">()
  const set = (box: keyof Typed) => (words: string) => setTyped((was) => ({ ...was, [box]: words }))
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    // Left as it is while the window closes.
    if (open) {
      setTyped(start)
      boxes.startAgain()
    }
  }

  const me = useKnownVisitor((who) => {
    if (!replacing) setTyped((was) => ({ ...was, contactEmail: was.contactEmail || who.email }))
  }, open)

  const email = typed.contactEmail.trim()
  const wrong: { email?: string } = !email
    ? { email: "An email is needed, so we can check it is yours." }
    : looksLikeEmail(email)
      ? {}
      : { email: "That does not look like an email address." }
  const problem = boxes.shown(wrong).email
  const dirty = (Object.keys(EMPTY) as (keyof Typed)[]).some(
    (box) => typed[box].trim() !== start[box].trim() && me.wrote(typed[box])
  )

  const send = () => {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    if (wrong.email) {
      document.getElementById("person-claim-email")?.focus()
      return
    }
    void run(async () => {
      if (replacing) {
        onSent((await sendPersonClaimLinkAgain(person.id, typed)).sentTo)
      } else {
        await submitPersonClaim(person.id, typed)
        onSent(email)
      }
    })
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Is this you?</DialogTitle>
            <DialogDescription>
              {replacing
                ? `For ${person.shortName}'s page. We email a new link to the address you give, and the one we sent before stops working.`
                : `For ${person.shortName}'s page. We email the address you give to check it is yours, then somebody reads the request by hand.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>Your email</CardTitle>
                <CardDescription>
                  An address on your own website or your work's is checked fastest, but any address you can read will do. It is never shown
                  on the page.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 pb-1">
                <FormTextField
                  id="person-claim-email"
                  label="Email"
                  type="email"
                  autoComplete="email"
                  max={PERSON_EMAIL_MAX}
                  value={typed.contactEmail}
                  onChange={set("contactEmail")}
                  disabled={busy}
                  problem={problem}
                  onBlur={() => boxes.leave("email")}
                />
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader>
                <CardTitle>Anything that helps</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <FormTextField
                  id="person-claim-proof"
                  label="Link (optional)"
                  hint="A page naming you, such as your own site or your profile where you work."
                  type="url"
                  placeholder="https://"
                  max={PERSON_LINK_MAX}
                  value={typed.proofUrl}
                  onChange={set("proofUrl")}
                  disabled={busy}
                />
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="person-claim-message">Message (optional)</FieldLabel>
                    <CharacterCount value={typed.message} max={CLAIM_MESSAGE_MAX} />
                  </div>
                  <Textarea
                    id="person-claim-message"
                    rows={1}
                    maxLength={CLAIM_MESSAGE_MAX}
                    value={typed.message}
                    disabled={busy}
                    onChange={(event) => set("message")(event.target.value)}
                  />
                </div>
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={send}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              {replacing ? "Send a new link" : "Send my request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

import * as React from "react"
import {
  Loader2Icon,
  MailIcon,
} from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { CharacterCount } from "@/components/shared/character-count"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import {
  HumanCheck,
  type HumanCheckHandle,
} from "@/components/shell/human-check"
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
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { messageOwner } from "@/lib/api/directory/owner-messages"
import { getOwnerMessageErrorMessage, ownerMessageProblems } from "@/lib/directory/owner-message-sentences"
import {
  OWNER_MESSAGE_MAX,
  OWNER_MESSAGE_NAME_MAX,
} from "@/lib/directory/field-lengths"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { focusRing } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** "Message the owner", a line of the listing's card. */
export function MessageOwnerButton({
  listingId,
  title,
  humanCheckSiteKey,
}: {
  listingId: string
  title: string
  humanCheckSiteKey: string | null
}) {
  return (
    <MessageRow
      subjectId={listingId}
      label="Message the owner"
      sentWords="Message sent. The owner replies to you by email."
      description={`To the people who look after ${title}. They answer you by email, and their address stays private.`}
      reader="The owner"
      placeholder="Do you take bookings for a group of twelve on a Saturday?"
      humanCheckSiteKey={humanCheckSiteKey}
      send={(typed) => messageOwner({ listingId, ...typed })}
    />
  )
}

type MessageWords = {
  /** The listing or the person it is about. */
  subjectId: string
  /** The line of the card, and the window's title. */
  label: string
  description: string
  /** Who gets it, starting a sentence: "The owner". */
  reader: string
  placeholder: string
  humanCheckSiteKey: string | null
  send: (typed: { name: string; email: string; message: string; humanCheckToken?: string }) => Promise<unknown>
}

/**
 * A line of a listing's or a person's card, and the window behind it, for a
 * message the site passes on by email.
 *
 * Only drawn when the site has it switched on and somebody holds the approved
 * claim; the page is told yes or no and never who. The visitor writes, the
 * site emails the reader with the visitor's address to reply to, and the
 * visitor gets a short note that it went.
 */
export function MessageRow({ sentWords, ...words }: MessageWords & { sentWords: string }) {
  const [open, setOpen] = React.useState(false)
  const [sent, setSent] = React.useState(false)

  if (sent) {
    return (
      <p className={`${LISTING_ROW_CLASS} text-muted-foreground`}>
        {sentWords}
      </p>
    )
  }

  return (
    <>
      {/* A plain button for the same reason "Report a problem" is one: this
          is a line of the card, and the UI standard forbids overriding a
          control's height at the call site to make one look like one. */}
      <button
        type="button"
        className={cn(
          `${LISTING_ROW_CLASS} w-full text-left hover:bg-accent/40`,
          focusRing
        )}
        onClick={() => setOpen(true)}
      >
        <MailIcon className="size-4 shrink-0" aria-hidden="true" />
        {words.label}
      </button>
      <MessageDialog
        open={open}
        {...words}
        onClose={() => setOpen(false)}
        onSent={() => {
          setOpen(false)
          setSent(true)
        }}
      />
    </>
  )
}

function MessageDialog({
  open,
  subjectId,
  label,
  description,
  reader,
  placeholder,
  humanCheckSiteKey,
  send: pass,
  onClose,
  onSent,
}: MessageWords & {
  open: boolean
  onClose: () => void
  onSent: () => void
}) {
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [message, setMessage] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const boxes = useLeftBoxes<"name" | "email" | "message">()
  const wrong = ownerMessageProblems({ name, email, message })
  const problems = boxes.shown(wrong)
  const humanCheckRef = React.useRef<HumanCheckHandle>(null)

  // Empty each time it opens, the way the claim and report windows are: a
  // message cancelled yesterday is not one to send to the owner today.
  const [openedFor, setOpenedFor] = React.useState<string | null>(null)
  const key = open ? subjectId : null
  if (openedFor !== key) {
    setOpenedFor(key)
    setName("")
    setEmail("")
    setMessage("")
    boxes.startAgain()
  }

  const me = useKnownVisitor((who) => {
    setName((was) => was || who.name)
    setEmail((was) => was || who.email)
  }, key)
  const dirty = me.wrote(name) || me.wrote(email) || Boolean(message.trim())

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`owner-message-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const humanCheckToken = humanCheckSiteKey
        ? await humanCheckRef.current?.getToken()
        : undefined
      if (humanCheckSiteKey && !humanCheckToken) {
        showErrorToast(
          "We could not confirm you are a person. Please try again."
        )
        humanCheckRef.current?.reset()
        return
      }
      await pass({
        name,
        email,
        message,
        humanCheckToken: humanCheckToken ?? undefined,
      })
      setName("")
      setEmail("")
      setMessage("")
      onSent()
    } catch (error) {
      showErrorToast(getOwnerMessageErrorMessage(error))
      // Each answer is good once, so a second try needs a fresh one.
      humanCheckRef.current?.reset()
    } finally {
      setSending(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={sending} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            {/* The listing's name sits in the line below, not in the title,
                for the reason the report window gives: a long name ran under
                the close button on a phone. */}
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>You</CardTitle>
                <CardDescription>
                  {reader} sees your name and replies to this address. It is
                  never shown on the site.
                </CardDescription>
              </CardHeader>
              {/* The 4px gives the last box's message its full height above the card's edge. */}
              <CardContent className="grid gap-4 pb-1">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="relative grid content-start gap-2">
                    <FieldLabel htmlFor="owner-message-name">
                      Your name
                    </FieldLabel>
                    <Input
                      id="owner-message-name"
                      autoComplete="name"
                      maxLength={OWNER_MESSAGE_NAME_MAX}
                      value={name}
                      disabled={sending}
                      aria-invalid={Boolean(problems.name)}
                      aria-describedby={problems.name ? "owner-message-name-problem" : undefined}
                      onBlur={() => boxes.leave("name")}
                      onChange={(event) => setName(event.target.value)}
                    />
                    <FieldProblem id="owner-message-name" problem={problems.name ?? null} />
                  </div>
                  <div className="relative grid content-start gap-2">
                    <FieldLabel htmlFor="owner-message-email">
                      Your email
                    </FieldLabel>
                    <Input
                      id="owner-message-email"
                      type="email"
                      autoComplete="email"
                      maxLength={255}
                      value={email}
                      disabled={sending}
                      aria-invalid={Boolean(problems.email)}
                      aria-describedby={problems.email ? "owner-message-email-problem" : undefined}
                      onBlur={() => boxes.leave("email")}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                    <FieldProblem id="owner-message-email" problem={problems.email ?? null} />
                    <OtherEmailNote who={me} email={email} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>Your message</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pb-1">
                <div className="relative grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="owner-message-message">Message</FieldLabel>
                    <CharacterCount value={message} max={OWNER_MESSAGE_MAX} />
                  </div>
                  <Textarea
                    id="owner-message-message"
                    rows={1}
                    maxLength={OWNER_MESSAGE_MAX}
                    placeholder={placeholder}
                    value={message}
                    disabled={sending}
                    aria-invalid={Boolean(problems.message)}
                    aria-describedby={problems.message ? "owner-message-message-problem" : undefined}
                    onBlur={() => boxes.leave("message")}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                  <FieldProblem id="owner-message-message" problem={problems.message ?? null} />
                </div>
                <HumanCheck ref={humanCheckRef} siteKey={humanCheckSiteKey} />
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
            {/* Kept enabled: the boxes say what is missing when it is clicked. */}
            <Button
              type="button"
              disabled={sending}
              onClick={() => void send()}
            >
              {sending ? <Loader2Icon className="animate-spin" /> : null}
              Send message
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

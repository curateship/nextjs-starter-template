import * as React from "react"
import { Loader2Icon, MailIcon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { CharacterCount } from "@/components/shared/character-count"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import { askAboutThisJob, type PublicJob } from "@/lib/api/jobs/public"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { OWNER_MESSAGE_MAX, OWNER_MESSAGE_NAME_MAX } from "@/lib/directory/field-lengths"
import { getOwnerMessageErrorMessage, ownerMessageProblems } from "@/lib/directory/owner-message-sentences"
import { focusRing } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const EMPTY = { name: "", email: "", message: "" }

/**
 * "Ask about this job" under Apply, and the window behind it (task jobs/01,
 * Part 15). The question goes to the employer by email, and their answer goes
 * straight to the visitor. The page never learns the employer's address.
 */
export function AskAboutJob({ job, humanCheckSiteKey }: { job: PublicJob; humanCheckSiteKey: string | null }) {
  const [open, setOpen] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  const [values, setValues] = React.useState(EMPTY)
  const me = useKnownVisitor(({ name, email }) =>
    setValues((was) => ({ ...was, name: was.name || name, email: was.email || email })),
    open
  )
  const [sending, setSending] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)
  const boxes = useLeftBoxes<keyof typeof EMPTY>()
  const wrong = ownerMessageProblems(values)
  const problems = boxes.shown(wrong)

  const set = (box: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target
    setValues((was) => ({ ...was, [box]: value }))
  }
  const close = () => {
    setOpen(false)
    // Empty each time it opens: a question cancelled is not one to send later.
    setValues(EMPTY)
    boxes.startAgain()
  }

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`ask-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      await askAboutThisJob({ jobId: job.id, ...values, humanCheckToken: token ?? undefined })
      close()
      setSent(true)
    } catch (error) {
      showErrorToast(getOwnerMessageErrorMessage(error))
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <p role="status" className={`${LISTING_ROW_CLASS} text-muted-foreground`}>
        Your question is sent. {job.placeName} will reply to you by email.
      </p>
    )
  }
  return (
    <>
      {/* A plain button for the same reason "Report a problem" is one: it is a
          line of the card, and the UI standard forbids overriding a control's
          height at the call site to make one look like one. It is drawn as a
          listing's "Message the owner" is (polish/16, Part 29). */}
      <button
        type="button"
        className={cn(`${LISTING_ROW_CLASS} w-full text-left hover:bg-accent/40`, focusRing)}
        onClick={() => setOpen(true)}
      >
        <MailIcon className="size-4 shrink-0" aria-hidden="true" />
        Ask about this job
      </button>
      <FormDialog open={open} dirty={Object.values(values).some(me.wrote)} busy={sending} onClose={close}>
        {(requestClose) => (
          <DialogContent variant="admin" className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Ask about this job</DialogTitle>
              <DialogDescription>
                {job.title} at {job.placeName}. They answer you by email.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Card size="sm">
                {/* The 4px gives the last box's message its full height above the card's edge. */}
                <CardContent className="grid gap-4 pb-1">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="relative grid content-start gap-2">
                      <FieldLabel htmlFor="ask-name">Your name</FieldLabel>
                      <Input
                        id="ask-name"
                        autoComplete="name"
                        maxLength={OWNER_MESSAGE_NAME_MAX}
                        value={values.name}
                        disabled={sending}
                        aria-invalid={Boolean(problems.name)}
                        aria-describedby={problems.name ? "ask-name-problem" : undefined}
                        onBlur={() => boxes.leave("name")}
                        onChange={set("name")}
                      />
                      <FieldProblem id="ask-name" problem={problems.name ?? null} />
                    </div>
                    <div className="relative grid content-start gap-2">
                      <FieldLabel htmlFor="ask-email">Your email</FieldLabel>
                      <Input
                        id="ask-email"
                        type="email"
                        autoComplete="email"
                        maxLength={255}
                        value={values.email}
                        disabled={sending}
                        aria-invalid={Boolean(problems.email)}
                        aria-describedby={problems.email ? "ask-email-problem" : undefined}
                        onBlur={() => boxes.leave("email")}
                        onChange={set("email")}
                      />
                      <FieldProblem id="ask-email" problem={problems.email ?? null} />
                      <OtherEmailNote who={me} email={values.email} />
                    </div>
                  </div>
                  <div className="relative grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="ask-message">Your question</FieldLabel>
                      <CharacterCount value={values.message} max={OWNER_MESSAGE_MAX} />
                    </div>
                    <Textarea
                      id="ask-message"
                      rows={3}
                      maxLength={OWNER_MESSAGE_MAX}
                      value={values.message}
                      disabled={sending}
                      aria-invalid={Boolean(problems.message)}
                      aria-describedby={problems.message ? "ask-message-problem" : undefined}
                      onBlur={() => boxes.leave("message")}
                      onChange={set("message")}
                    />
                    <FieldProblem id="ask-message" problem={problems.message ?? null} />
                  </div>
                  <HumanCheck ref={humanCheck} siteKey={humanCheckSiteKey} />
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={sending} onClick={requestClose}>
                Cancel
              </Button>
              {/* Kept enabled: a click marks what is missing. */}
              <Button type="button" disabled={sending} onClick={() => void send()}>
                {sending ? <Loader2Icon className="animate-spin" /> : null}
                Send question
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </FormDialog>
    </>
  )
}

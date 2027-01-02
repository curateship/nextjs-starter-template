import * as React from "react"
import {
  FlagIcon,
  Loader2Icon,
} from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  getListingReportErrorMessage,
  reportListingProblem,
} from "@/lib/api/directory/reports"
import { reportTrackerPlaceProblem } from "@/lib/api/city-tracker/reports"
import { reportPersonProblem } from "@/lib/api/directory-people/reports"
import { reportEventProblem } from "@/lib/api/events/reports"
import { reportJobProblem } from "@/lib/api/jobs/reports"
import { reportDealProblem } from "@/lib/api/promotions/reports"
import { reportRealEstateProblem } from "@/lib/api/real-estate/reports"
import { LISTING_REPORT_NOTE_MAX } from "@/lib/directory/field-lengths"
import {
  EVENT_REPORT_REASONS,
  JOB_REPORT_REASONS,
  LISTING_REPORT_REASONS,
  PERSON_REPORT_REASONS,
  PROMOTION_REPORT_REASONS,
  PROPERTY_REPORT_REASONS,
  TRACKER_REPORT_REASONS,
  REPORT_REASON_LABELS,
  reportProblems,
  type EventReportReason,
  type JobReportReason,
  type ListingReportReason,
  type PersonReportReason,
  type PromotionReportReason,
  type PropertyReportReason,
  type ReportKind,
  type ReportReason,
  type TrackerReportReason,
} from "@/lib/directory/report-reasons"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { focusRing } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * Each kind's reasons in picker order, the one the picker starts on, and the
 * example in the note box. The listing's example is about hours; an event's is
 * about the day, because that is what goes wrong with one.
 */
const FORM_FOR: Record<
  ReportKind,
  {
    reasons: readonly ReportReason[]
    first: ReportReason
    example: string
  }
> = {
  listing: {
    reasons: LISTING_REPORT_REASONS,
    first: "wrong_hours",
    example: "Closed at 4pm on Sunday, not 6pm.",
  },
  event: {
    reasons: EVENT_REPORT_REASONS,
    first: "wrong_time",
    example: "It moved to Saturday the 3rd.",
  },
  promotion: {
    reasons: PROMOTION_REPORT_REASONS,
    first: "not_honoured",
    example: "They said the offer ended last week.",
  },
  job: {
    reasons: JOB_REPORT_REASONS,
    first: "filled",
    example: "They told me it was filled last week.",
  },
  property: {
    reasons: PROPERTY_REPORT_REASONS,
    first: "gone",
    example: "The agent told me it sold last week.",
  },
  person: {
    reasons: PERSON_REPORT_REASONS,
    first: "wrong_details",
    example: "They moved to the clinic on Main Street.",
  },
  tracker: {
    reasons: TRACKER_REPORT_REASONS,
    first: "wrong_details",
    example: "The sign on the door says it opens in May.",
  },
}

/**
 * "Report a problem" under a listing's details or at the foot of an event, a
 * deal or a job, and the window behind it.
 *
 * Deliberately the quietest control on the page: a small link, not a button.
 * It is for the handful of readers who know something the site does not, and a
 * page where complaining is as loud as claiming reads as a page that expects to
 * be wrong.
 *
 * `asRow` draws it as the last line of the listing's card of links instead,
 * which is where somebody who has just read the hours and knows they are wrong
 * is already looking.
 *
 * No account, because the person who drove to the bakery and found it shut has
 * none. Nothing they send appears on the page, and the page does not change:
 * an admin reads the report and fixes the listing or event by hand.
 */
export function ReportProblemButton({
  kind,
  subjectId,
  title,
  asRow = false,
  startOn,
}: {
  kind: ReportKind
  /** The listing's, the event's, the deal's, the job's, the property's, the person's or the City tracker place's id. */
  subjectId: string
  title: string
  /** Drawn as a line of the listing's card rather than as a small link. */
  asRow?: boolean
  /** Opens the window on arrival with this reason picked, for a link in an email. */
  startOn?: ReportReason
}) {
  const [open, setOpen] = React.useState(Boolean(startOn))
  const [sent, setSent] = React.useState(false)

  if (sent) {
    return (
      <p
        className={
          asRow
            ? `${LISTING_ROW_CLASS} text-muted-foreground`
            : "text-xs text-muted-foreground"
        }
      >
        Thank you. Somebody who looks after this site will read it.
      </p>
    )
  }

  return (
    <>
      {/* A plain button, not the Button primitive: this is a line of text in
          the page, and the UI standard forbids overriding a control's height
          at the call site to make one look like one. The focus ring is the
          shared one, so a keyboard stop here looks like every other. */}
      <button
        type="button"
        className={cn(
          asRow
            ? `${LISTING_ROW_CLASS} w-full text-left text-muted-foreground hover:bg-accent/40`
            : // 24 pixels to tap, taken back by the margin, so the lines around it stay where they are.
              "-my-1 rounded-sm py-1 text-xs text-muted-foreground underline-offset-4 hover:underline",
          focusRing
        )}
        onClick={() => setOpen(true)}
      >
        {asRow ? (
          <FlagIcon className="size-4 shrink-0" aria-hidden="true" />
        ) : null}
        Report a problem
      </button>
      <ReportProblemDialog
        open={open}
        kind={kind}
        subjectId={subjectId}
        title={title}
        first={startOn ?? FORM_FOR[kind].first}
        onClose={() => setOpen(false)}
        onSent={() => {
          setOpen(false)
          setSent(true)
        }}
      />
    </>
  )
}

function ReportProblemDialog({
  open,
  kind,
  subjectId,
  title,
  first: firstReason,
  onClose,
  onSent,
}: {
  open: boolean
  kind: ReportKind
  subjectId: string
  title: string
  /** The reason the picker starts on. */
  first: ReportReason
  onClose: () => void
  onSent: () => void
}) {
  const form = FORM_FOR[kind]
  const [reason, setReason] = React.useState<ReportReason>(firstReason)
  const [note, setNote] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const boxes = useLeftBoxes<"note" | "email">()
  const wrong = reportProblems({ reason, note, email })
  const problems = boxes.shown(wrong)

  // Emptied as the window opens rather than in an effect, so a second report
  // never starts with the first one's words still in it.
  const [openedFor, setOpenedFor] = React.useState<string | null>(null)
  const key = open ? subjectId : null
  if (openedFor !== key) {
    setOpenedFor(key)
    setReason(firstReason)
    setNote("")
    setEmail("")
    boxes.startAgain()
  }

  const me = useKnownVisitor((who) => setEmail((was) => was || who.email), key)
  const dirty = me.wrote(email) || Boolean(note.trim())

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`report-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      if (kind === "tracker") {
        await reportTrackerPlaceProblem({
          placeId: subjectId,
          reason: reason as TrackerReportReason,
          note,
          reporterEmail: email,
        })
      } else if (kind === "person") {
        await reportPersonProblem({
          personId: subjectId,
          reason: reason as PersonReportReason,
          note,
          reporterEmail: email,
        })
      } else if (kind === "property") {
        await reportRealEstateProblem({
          propertyId: subjectId,
          reason: reason as PropertyReportReason,
          note,
          reporterEmail: email,
        })
      } else if (kind === "job") {
        await reportJobProblem({
          jobId: subjectId,
          reason: reason as JobReportReason,
          note,
          reporterEmail: email,
        })
      } else if (kind === "promotion") {
        await reportDealProblem({
          promotionId: subjectId,
          reason: reason as PromotionReportReason,
          note,
          reporterEmail: email,
        })
      } else if (kind === "event") {
        await reportEventProblem({
          eventId: subjectId,
          reason: reason as EventReportReason,
          note,
          reporterEmail: email,
        })
      } else {
        await reportListingProblem({
          listingId: subjectId,
          reason: reason as ListingReportReason,
          note,
          reporterEmail: email,
        })
      }
      onSent()
    } catch (error) {
      // The server's own words — "Tell us in a line or two what is wrong" —
      // rather than a code.
      showErrorToast(getListingReportErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={sending} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            {/* The page's name sits in the line below rather than in the
                title. A long event name in the title ran under the window's
                close button on a phone, because the shared title is one line
                and cut off. */}
            <DialogTitle>Report a problem</DialogTitle>
            <DialogDescription>
              About {title}. This goes to the people who run the site. The page
              does not change until one of them fixes it.
              {kind === "listing" && (reason === "wrong_hours" || reason === "wrong_contact")
                ? " If somebody from the place looks after this page, they can read your note too, but never your email."
                : null}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>What is wrong</CardTitle>
                <CardDescription>
                  Pick the problem, then say what you saw.
                </CardDescription>
              </CardHeader>
              {/* The 4px gives the last box's message its full height above the card's edge. */}
              <CardContent className="grid gap-4 pb-1">
                <div className="grid gap-2">
                  <FieldLabel htmlFor="report-reason">The problem</FieldLabel>
                  <Select
                    value={reason}
                    disabled={sending}
                    onValueChange={(value) => setReason(value as ReportReason)}
                  >
                    <SelectTrigger
                      id="report-reason"
                      className="w-full sm:w-fit"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {form.reasons.map((value) => (
                        <SelectItem key={value} value={value}>
                          {REPORT_REASON_LABELS[value]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="relative grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel
                      htmlFor="report-note"
                      hint="What you saw, and when. Needed when you pick “Something else”."
                    >
                      Note
                    </FieldLabel>
                    <CharacterCount
                      value={note}
                      max={LISTING_REPORT_NOTE_MAX}
                    />
                  </div>
                  <Textarea
                    id="report-note"
                    rows={1}
                    maxLength={LISTING_REPORT_NOTE_MAX}
                    placeholder={reason === "take_down" ? "Anything that helps us check it is you." : form.example}
                    value={note}
                    disabled={sending}
                    aria-invalid={Boolean(problems.note)}
                    aria-describedby={problems.note ? "report-note-problem" : undefined}
                    onBlur={() => boxes.leave("note")}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  <FieldProblem id="report-note" problem={problems.note ?? null} />
                </div>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>{reason === "take_down" ? "How to reach you" : "If you want a reply"}</CardTitle>
                <CardDescription>
                  {reason === "take_down"
                    ? "Needed, so the people who run the site can check it is you. It is never shown on the site."
                    : "Optional. Nothing is sent to it automatically, and it is never shown on the site."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 pb-1">
                <div className="relative grid gap-2">
                  <FieldLabel htmlFor="report-email">Your email</FieldLabel>
                  <Input
                    id="report-email"
                    type="email"
                    autoComplete="email"
                    /* The same cap the endpoint's validator has. Without it a
                       pasted essay dies in the validator and the visitor gets
                       its wording instead of ours. */
                    maxLength={255}
                    value={email}
                    disabled={sending}
                    aria-invalid={Boolean(problems.email)}
                    aria-describedby={problems.email ? "report-email-problem" : undefined}
                    onBlur={() => boxes.leave("email")}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                  <FieldProblem id="report-email" problem={problems.email ?? null} />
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
            {/* Kept enabled: the boxes say what is wrong when it is clicked, and
                a button that greys itself out never says why. */}
            <Button
              type="button"
              disabled={sending}
              onClick={() => void send()}
            >
              {sending ? <Loader2Icon className="animate-spin" /> : null}
              Send the report
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

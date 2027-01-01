import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PaperclipIcon } from "lucide-react"
import { toast } from "sonner"

import { RefusalQuestion } from "@/components/directory/refusal-question"
import { RealEstateSelect } from "@/components/real-estate/real-estate-form-fields"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getOwnerRealEstateErrorMessage,
  loadMyPropertyPeople,
  saveMyEnquiryStage,
  saveMyRentalApplicationStage,
} from "@/lib/api/real-estate/owner"
import { formatEventShortDay } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  ENQUIRY_KEEP_DAYS,
  ENQUIRY_STAGE_LABELS,
  ENQUIRY_STAGES,
  type EnquiryStage,
  type RealEstateEnquiry,
} from "@/lib/real-estate/enquiry-fields"
import type { RealEstateViewing } from "@/lib/real-estate/real-estate-times"
import {
  notGoingAheadWords,
  RENTAL_APPLICATION_KEEP_DAYS,
  RENTAL_STAGE_LABELS,
  RENTAL_STAGES,
  rentalFileHref,
  type RentalApplication,
  type RentalStage,
} from "@/lib/real-estate/rental-application-fields"
import { cn } from "@/lib/utils"

/** Which of a property's three lists the window shows. The emails link to each by name. */
export type OwnerPeopleKind = "enquiries" | "viewings" | "applications"

/** `none` is true before anybody came and after everybody was deleted. */
const WORDS: Record<OwnerPeopleKind, { name: string; kept: string; none: string }> = {
  enquiries: {
    name: "Enquiries",
    kept: `Kept until ${ENQUIRY_KEEP_DAYS} days after the property ends.`,
    none: "No enquiries are kept for this property.",
  },
  viewings: {
    name: "Viewings",
    kept: `Kept until ${ENQUIRY_KEEP_DAYS} days after the property ends.`,
    none: "No viewings are kept for this property.",
  },
  applications: {
    name: "Rental applications",
    kept: `Kept until ${RENTAL_APPLICATION_KEEP_DAYS} days after the property ends, with their files.`,
    none: "No rental applications are kept for this property.",
  },
}

/**
 * Everybody who asked about, booked a viewing of, or applied to rent one of
 * the agent's own properties (task real-estate/01, Parts 32, 36 and 37), read
 * when the window opens so it is never stale. The email about each links
 * straight here, with the property in the page's address.
 */
export function OwnerPeopleDialog({
  open,
  onClose,
}: {
  open: { kind: OwnerPeopleKind; propertyId: string } | null
  onClose: () => void
}) {
  const router = useRouter()
  const propertyId = open?.propertyId
  const read = useLoad(
    async () => {
      if (!propertyId) return null
      const found = await loadMyPropertyPeople(propertyId)
      if (!found) throw new Error("That property is not one of yours.")
      return found
    },
    getOwnerRealEstateErrorMessage,
    { keys: [propertyId] }
  )
  const [refusing, setRefusing] = React.useState<RentalApplication | null>(null)
  const [run, busy] = useAsyncAction(getOwnerRealEstateErrorMessage)
  // The window keeps the last property's people while it closes, and never shows them for the next one.
  const found = read.data && (!propertyId || read.data.property.id === propertyId) ? read.data : null
  // The list it last showed, kept while it closes.
  const [kind, setKind] = React.useState<OwnerPeopleKind>("enquiries")
  if (open && open.kind !== kind) setKind(open.kind)
  const words = WORDS[kind]

  const setEnquiryStage = (enquiry: RealEstateEnquiry, stage: EnquiryStage) =>
    void run(async () => {
      await saveMyEnquiryStage({ propertyId: enquiry.propertyId, enquiryId: enquiry.id, stage })
      read.retry()
    })
  const setRentalStage = (application: RentalApplication, stage: RentalStage, emailThem = false) =>
    void run(async () => {
      const { emailed } = await saveMyRentalApplicationStage({
        propertyId: application.propertyId,
        applicationId: application.id,
        stage,
        emailThem,
      })
      setRefusing(null)
      read.retry()
      // Amber, as on the admin's side: the stage held, only the email did not go.
      if (emailThem && !emailed) toast.warning("Marked as Not going ahead, but the email could not be sent.")
    })

  const close = () => {
    onClose()
    // Somebody may have asked while it was open, so the numbers beside the property are read again.
    void router.invalidate()
  }

  const list = found ? found[kind] : []
  return (
    <Dialog open={open !== null} onOpenChange={(next) => !next && close()}>
      <DialogContent variant="admin">
        <DialogHeader>
          {/* The property's name sits in the line under the title, where a long one wraps and is not cut short. */}
          <DialogTitle>{words.name}</DialogTitle>
          <DialogDescription>
            {found ? `${found.property.title}. ` : ""}
            {words.kept}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {found ? (
            <>
              {list.length === 0 ? <p className="text-sm text-muted-foreground">{words.none}</p> : null}
              {kind === "enquiries"
                ? found.enquiries.map((enquiry) => (
                    <Enquiry
                      key={enquiry.id}
                      enquiry={enquiry}
                      busy={busy}
                      onStage={(stage) => stage !== enquiry.stage && setEnquiryStage(enquiry, stage)}
                    />
                  ))
                : null}
              {kind === "viewings" ? found.viewings.map((viewing) => <Viewing key={viewing.id} viewing={viewing} />) : null}
              {kind === "applications"
                ? found.applications.map((application) => (
                    <Application
                      key={application.id}
                      application={application}
                      busy={busy}
                      onStage={(stage) => {
                        if (stage === application.stage) return
                        if (stage === "not_going_ahead") setRefusing(application)
                        else setRentalStage(application, stage)
                      }}
                    />
                  ))
                : null}
              {kind === "viewings" ? null : (
                <p className="text-xs text-muted-foreground">
                  {kind === "applications"
                    ? "People who applied never see these stages. Nothing checks their files for viruses, so open them with care."
                    : "People who asked never see these stages."}
                </p>
              )}
            </>
          ) : read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : (
            <LoadingRow label="Reading them…" />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={close}>
            Done
          </Button>
        </DialogFooter>
        {/* Inside the window, so a click in the question isn't a click outside the window. */}
        {refusing ? (
          <RefusalQuestion
            name={refusing.name}
            label="Not going ahead"
            words={notGoingAheadWords({ title: refusing.propertyTitle })}
            emailedAt={refusing.refusalSentAt}
            busy={busy}
            onClose={() => setRefusing(null)}
            onConfirm={(emailThem) => setRentalStage(refusing, "not_going_ahead", emailThem)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

const CONTACT_LINK = cn("rounded-sm underline underline-offset-2", focusRing)

/** Who they are and when they came. The email to them starts with the property's name as its subject. */
function Who({ name, email, at, propertyTitle }: { name: string; email: string; at: Date; propertyTitle: string }) {
  return (
    <CardHeader>
      <CardTitle className="wrap-anywhere">{name}</CardTitle>
      <CardDescription className="wrap-anywhere">
        <a href={`mailto:${email}?subject=${encodeURIComponent(propertyTitle)}`} className={CONTACT_LINK}>
          {email}
        </a>
        {` · ${formatDate(at)}`}
      </CardDescription>
    </CardHeader>
  )
}

function Enquiry({
  enquiry,
  busy,
  onStage,
}: {
  enquiry: RealEstateEnquiry
  busy: boolean
  onStage: (stage: EnquiryStage) => void
}) {
  return (
    <Card size="sm">
      <Who name={enquiry.name} email={enquiry.email} at={enquiry.createdAt} propertyTitle={enquiry.propertyTitle} />
      <CardContent className="grid gap-3 text-sm">
        {enquiry.unitName ? <p className="text-muted-foreground">About unit {enquiry.unitName}.</p> : null}
        <p className="whitespace-pre-line wrap-anywhere">{enquiry.message}</p>
        {enquiry.wantsViewing ? <p className="text-muted-foreground">Would like a viewing.</p> : null}
        <RealEstateSelect
          id={`enquiry-stage-${enquiry.id}`}
          label="Stage"
          value={enquiry.stage}
          options={ENQUIRY_STAGES.map((stage) => ({ value: stage, label: ENQUIRY_STAGE_LABELS[stage] }))}
          disabled={busy}
          onChange={(stage) => stage && onStage(stage)}
        />
      </CardContent>
    </Card>
  )
}

function Viewing({ viewing }: { viewing: RealEstateViewing }) {
  return (
    <Card size="sm">
      <Who name={viewing.name} email={viewing.email} at={viewing.bookedAt} propertyTitle={viewing.propertyTitle} />
      <CardContent className="text-sm">
        {viewing.when}, for {viewing.minutes} minutes{viewing.passed ? ". It has passed." : "."}
      </CardContent>
    </Card>
  )
}

function Answer({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <p className="text-muted-foreground">{label}</p>
      <p className="whitespace-pre-line wrap-anywhere">{children}</p>
    </div>
  )
}

function Application({
  application,
  busy,
  onStage,
}: {
  application: RentalApplication
  busy: boolean
  onStage: (stage: RentalStage) => void
}) {
  return (
    <Card size="sm">
      <Who
        name={application.name}
        email={application.email}
        at={application.createdAt}
        propertyTitle={application.propertyTitle}
      />
      <CardContent className="grid gap-3 text-sm">
        <Answer label="Phone">
          <a href={`tel:${application.phone}`} className={CONTACT_LINK}>
            {application.phone}
          </a>
        </Answer>
        <Answer label="Wants to move in">{formatEventShortDay(application.moveIn)}</Answer>
        <Answer label="People">{application.people}</Answer>
        <Answer label="Rented before">{application.rentedBefore}</Answer>
        <Answer label="References">{application.references}</Answer>
        <Answer label="Credit check">{application.creditCheckOk ? "Agreed to one" : "Did not agree to one"}</Answer>
        {application.income ? <Answer label="Income">{application.income}</Answer> : null}
        {application.files.length ? (
          <div className="flex flex-wrap gap-2">
            {application.files.map((file) => (
              <Button key={file.id} asChild variant="outline" size="sm" className="w-fit max-w-full">
                <a href={rentalFileHref(file.id)}>
                  <PaperclipIcon aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </a>
              </Button>
            ))}
          </div>
        ) : null}
        <RealEstateSelect
          id={`rental-stage-${application.id}`}
          label="Stage"
          value={application.stage}
          options={RENTAL_STAGES.map((stage) => ({ value: stage, label: RENTAL_STAGE_LABELS[stage] }))}
          disabled={busy}
          onChange={(stage) => stage && onStage(stage)}
        />
        {application.stage === "not_going_ahead" ? (
          <p className="text-xs text-muted-foreground">
            {application.refusalSentAt ? `Emailed ${formatDate(application.refusalSentAt)}` : "Not emailed"}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

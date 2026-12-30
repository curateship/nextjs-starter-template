import * as React from "react"
import { CheckIcon, LightbulbIcon, MailCheckIcon, MapPinIcon, MessageSquareTextIcon, ReplyIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { RecordFrame } from "@/components/crm/record-frame"
import { ContactLink } from "@/components/directory/contact-link"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import { useAskFirst, type useKeptNotes } from "@/components/directory/listings-dashboard/queue-parts"
import { ProofLink, RecordMenu } from "@/components/directory/listings-dashboard/section-parts"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getTrackerErrorMessage, loadTrackerPlace, type SamePlace, type TrackerPlaceForAdmin } from "@/lib/api/city-tracker/places"
import { decideTip, loadTip, type TipAnswer, type TrackerTip } from "@/lib/api/city-tracker/tips-admin"
import { trackerDateText } from "@/lib/city-tracker/tracker-date"
import { standingLabel, TRACKER_STATUS_LABELS } from "@/lib/city-tracker/tracker-fields"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { waitingWords } from "@/lib/directory/listings-dashboard-page"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

type AnswerProps = ReturnType<ReturnType<typeof useKeptNotes>["noteFor"]> & {
  /** Where to go next: the draft it became, or nowhere in particular. */
  onDecided: (draftId?: string) => void
}

/** One tip on the right, once its sender has confirmed their email (task city-tracker/01, Part 12). */
export function TipRecord({ id, name, ...answer }: { id: string; name: string } & AnswerProps) {
  // Wrapped, so a tip that is gone is told apart from one still being read.
  const read = useLoad(() => loadTip(id).then((tip) => ({ tip })), getTrackerErrorMessage, { keys: [id] })
  const tip = read.data?.tip
  if (tip?.status === "pending_review") return <OpenTip tip={tip} {...answer} />
  return (
    <RecordFrame
      avatar={<LightbulbIcon aria-hidden />}
      title={name}
      hideLabel="Hide the tip"
      body={
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : read.data ? (
          <DetailNote>This is gone. Somebody may have answered it already.</DetailNote>
        ) : (
          <LoadingRow label="Opening the tip…" />
        )
      }
    />
  )
}

function OpenTip({ tip, note, setNote, onDecided }: { tip: TrackerTip } & AnswerProps) {
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [usePhoto, setUsePhoto] = React.useState(false)
  const [adding, setAdding] = React.useState<TrackerPlaceForAdmin | null>(null)
  const askReject = useAskFirst({
    title: "Reject this tip?",
    description: `${tip.contactEmail} is emailed that it isn't being used.${tip.photoUrl ? " The photo is deleted." : ""}`,
    confirmLabel: "Reject",
    busy,
  })
  const decide = (answer: TipAnswer) =>
    void run(async () => {
      const { emailed, placeId } = await decideTip(tip.id, answer)
      if (!emailed) toast.warning("Saved, but the email to the sender did not go.")
      onDecided(answer.kind === "draft" ? (placeId ?? undefined) : undefined)
    })
  const draft = () => decide({ kind: "draft", usePhoto })
  const reject = () => askReject.ask(() => decide({ kind: "reject", note }))
  /** Reads the place first, so the window can show what changes. */
  const askToAdd = (place: SamePlace) =>
    void run(async () => {
      const found = await loadTrackerPlace(place.id)
      if (!found) throw new Error("That place is gone.")
      setAdding(found)
    })
  const when = tip.date ? trackerDateText(tip.date) : "Not given"
  return (
    <>
      <RecordFrame
        avatar={<LightbulbIcon aria-hidden />}
        title={tip.name}
        line={`Tip, ${waitingWords(tip.createdAt)}`}
        hideLabel="Hide the tip"
        actions={
          <RecordMenu
            label="Tip menu"
            actions={[
              { label: "Make a draft", icon: <CheckIcon className="size-4" />, onSelect: draft, disabled: busy },
              { label: "Reject", icon: <XIcon className="size-4" />, destructive: true, onSelect: reject, disabled: busy },
            ]}
          />
        }
        body={
          <>
            {askReject.dialog}
            <SamePlaceNote typed={{ name: tip.name, address: tip.address, website: tip.link }} busy={busy} onAdd={askToAdd} />
            <PanelCard storageId="tracker-tip-what" icon={<MapPinIcon />} title="What they sent">
              <div className="grid gap-3">
                <DetailRows>
                  <DetailRow label="What happened" value={TRACKER_STATUS_LABELS[tip.what]} />
                  <DetailRow label="Where" value={tip.address} multiline />
                  <DetailRow label="When" value={when} />
                  <DetailRow label="Web link" value={tip.link ? <ProofLink url={tip.link} /> : "Not given"} multiline />
                </DetailRows>
                {tip.words ? <p className="text-sm whitespace-pre-wrap wrap-anywhere">{tip.words}</p> : null}
                {tip.photoUrl ? (
                  <div className="grid gap-2">
                    <img
                      src={tip.photoUrl}
                      alt={`${tip.name}, the photo sent in`}
                      className="max-h-48 max-w-full justify-self-start rounded-lg border object-contain"
                    />
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="tip-use-photo"
                        checked={usePhoto}
                        disabled={busy}
                        onCheckedChange={(next) => setUsePhoto(next === true)}
                      />
                      <Label htmlFor="tip-use-photo">Use this photo</Label>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      They say the photo is theirs. Leave this unticked and it is deleted once you answer.
                    </p>
                  </div>
                ) : null}
              </div>
            </PanelCard>
            <PanelCard storageId="tracker-tip-from" icon={<MailCheckIcon />} title="Who sent it">
              <div className="grid gap-2">
                <span className="min-w-0 truncate text-sm">
                  <ContactLink value={tip.contactEmail} />
                </span>
                <p className="text-sm text-muted-foreground">They confirmed this address. Visitors never see it.</p>
              </div>
            </PanelCard>
            <PanelCard storageId="tracker-tip-note" icon={<ReplyIcon />} title="A note back">
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">Emailed to them only if you reject the tip.</p>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="tracker-tip-note">Note</FieldLabel>
                  <CharacterCount value={note} max={500} />
                </div>
                <Textarea
                  id="tracker-tip-note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  disabled={busy}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
            </PanelCard>
          </>
        }
        state={<span className="text-muted-foreground">Visitors see nothing until you publish.</span>}
        footer={
          <>
            <Button type="button" variant="outline" disabled={busy} onClick={reject}>
              Reject
            </Button>
            <Button type="button" disabled={busy} onClick={draft}>
              Make a draft
            </Button>
          </>
        }
      />
      <Dialog open={adding !== null} onOpenChange={(open) => !open && !busy && setAdding(null)}>
        <DialogContent variant="admin" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add the tip to {adding?.place.name}?</DialogTitle>
            <DialogDescription>
              {adding?.place.state === "published" ? "Its page changes at once." : "It is a draft, so visitors see nothing yet."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>{adding ? <WhatChanges tip={tip} current={adding} usePhoto={usePhoto} /> : null}</DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAdding(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => adding && decide({ kind: "add", placeId: adding.place.id, usePhoto })}
            >
              Add to this place
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** The old status crossed out over the new one, and what else the tip brings. */
function WhatChanges({ tip, current: { place, today }, usePhoto }: { tip: TrackerTip; current: TrackerPlaceForAdmin; usePhoto: boolean }) {
  const moves = tip.what !== place.status || tip.date !== null
  const now = tip.date ? `${TRACKER_STATUS_LABELS[tip.what]}, ${trackerDateText(tip.date)}` : TRACKER_STATUS_LABELS[tip.what]
  return (
    <div className="grid gap-3 text-sm">
      {moves ? (
        <div className="grid">
          <span className="text-muted-foreground line-through">
            <span className="sr-only">Was: </span>
            {[standingLabel(place), standingDateText(place, today)].filter(Boolean).join(", ")}
          </span>
          <span className="font-medium">
            <span className="sr-only">Now: </span>
            {now}
          </span>
        </div>
      ) : (
        <p>Its status stays {TRACKER_STATUS_LABELS[tip.what]}.</p>
      )}
      <ul className="grid gap-1 text-muted-foreground">
        {tip.link ? (
          <li className="flex items-center gap-2">
            <MessageSquareTextIcon aria-hidden className="size-4 shrink-0" />
            The web link joins its news links.
          </li>
        ) : null}
        {usePhoto ? <li>The photo becomes its main photo.</li> : null}
      </ul>
    </div>
  )
}

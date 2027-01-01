import * as React from "react"
import { CalendarIcon, ImageIcon, LightbulbIcon, LinkIcon, MailCheckIcon, MapPinIcon, MessageSquareTextIcon, SignpostIcon } from "lucide-react"

import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { OpeningRecord } from "@/components/crm/record-frame"
import { ContactLink } from "@/components/directory/contact-link"
import { ProofLink } from "@/components/directory/listings-dashboard/section-parts"
import { SentPhoto } from "@/components/directory/sent-photo"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Requests } from "@/components/shared/three-panel/requests-list"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { getTrackerErrorMessage, loadTrackerPlace, type SamePlace, type TrackerPlaceForAdmin } from "@/lib/api/city-tracker/places"
import { decideTip, loadTip, type TipAnswer, type TrackerTip } from "@/lib/api/city-tracker/tips-admin"
import { trackerDateText } from "@/lib/city-tracker/tracker-date"
import { standingLabel, TRACKER_STATUS_LABELS } from "@/lib/city-tracker/tracker-fields"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { REVIEW_STATUS_LABELS } from "@/lib/directory/review-status"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"

type AnswersTips = Pick<Requests<{ id: string }>, "work" | "noteFor" | "answer" | "rows">

/** One tip on the right, once its sender has confirmed their email (task city-tracker/01, Part 12). */
export function TipRecord({ id, name, requests, onGone }: { id: string; name: string; requests: AnswersTips; onGone: () => void }) {
  // Read again whenever the list is, so an answer given elsewhere shows.
  const read = useLoad(() => loadTip(id).then((tip) => ({ tip })), getTrackerErrorMessage, { keys: [id, requests.rows] })
  const tip = read.data?.tip
  if (tip) return <SentTip tip={tip} requests={requests} />
  return (
    <OpeningRecord
      title={name}
      icon={<LightbulbIcon aria-hidden />}
      noun="tip"
      error={read.error}
      onRetry={read.retry}
      gone={read.data !== null}
      onGone={onGone}
    />
  )
}

function SentTip({ tip, requests: { work, answer, noteFor } }: { tip: TrackerTip; requests: AnswersTips }) {
  const kept = noteFor(tip.id)
  const [usePhoto, setUsePhoto] = React.useState(false)
  /** The place it is about to be added to, read first so the question can show what changes. */
  const [adding, setAdding] = React.useState<TrackerPlaceForAdmin | null>(null)
  // Held while the question closes, so its words stay.
  const asked = useLastValue(adding)
  const decide = (how: TipAnswer) =>
    answer(tip.id, async () => {
      const { emailed, placeId } = await decideTip(tip.id, how)
      return { emailed, open: how.kind === "draft" && placeId ? { tab: "draft", open: placeId, q: undefined, page: undefined } : undefined }
    })
  const askToAdd = (place: SamePlace) =>
    void work.run(async () => {
      const found = await loadTrackerPlace(place.id)
      if (!found) throw new Error("That place is gone.")
      setAdding(found)
    })
  const waiting = tip.status === "pending_review"
  return (
    <RequestRecord
      kind="tracker-tip"
      noun="tip"
      icon={<LightbulbIcon aria-hidden />}
      title={tip.name}
      says="Tip"
      standing={{
        waiting,
        since: tip.createdAt,
        label: REVIEW_STATUS_LABELS[tip.status],
        approved: tip.status === "approved",
        answeredAt: tip.reviewedAt,
      }}
      approving="Visitors see nothing until you publish the draft."
      notices={<SamePlaceNote typed={{ name: tip.name, address: tip.address, website: tip.link }} busy={work.busy} onAdd={askToAdd} />}
      cards={
        <>
          {tip.photoUrl ? (
            <PanelCard storageId="tracker-tip-photo" icon={<ImageIcon />} title="Photo">
              <div className="grid gap-2">
                <SentPhoto url={tip.photoUrl} />
                {waiting ? (
                  <>
                    <div className="flex items-center gap-2">
                      <Checkbox id="tip-use-photo" checked={usePhoto} disabled={work.busy} onCheckedChange={(next) => setUsePhoto(next === true)} />
                      <Label htmlFor="tip-use-photo">Use this photo</Label>
                    </div>
                    <p className="text-sm text-muted-foreground">They say it is theirs. Without the tick it is deleted once you answer.</p>
                  </>
                ) : null}
              </div>
            </PanelCard>
          ) : null}
          <QuestionDropdown
            open={adding !== null}
            onOpenChange={(open) => (open ? undefined : setAdding(null))}
            title={`Add the tip to ${asked?.place.name ?? "this place"}?`}
            description={asked?.place.state === "published" ? "Its page changes at once." : "It is a draft, so visitors see nothing yet."}
            confirmLabel="Add to this place"
            destructive={false}
            loading={work.busy}
            onConfirm={() =>
              void work.run(async () => {
                if (!adding) return
                await decide({ kind: "add", placeId: adding.place.id, usePhoto })
                setAdding(null)
              })
            }
          >
            {asked ? <WhatChanges tip={tip} current={asked} usePhoto={usePhoto} /> : null}
          </QuestionDropdown>
        </>
      }
      note={kept}
      noteOnlyWithReject
      sentNote={tip.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Make a draft", act: () => void work.run(() => decide({ kind: "draft", usePhoto })) },
        reject: {
          title: `Reject the tip about ${tip.name}?`,
          description: `${tip.contactEmail} is emailed that it isn't being used.${tip.photoUrl ? " The photo is deleted." : ""}`,
          work: () => decide({ kind: "reject", note: kept.note }),
        },
        busy: work.busy,
        describeError: getTrackerErrorMessage,
      })}
      actions={[]}
    >
      <PropertyFact icon={<SignpostIcon />} label="What" value={TRACKER_STATUS_LABELS[tip.what]} />
      <PropertyFact icon={<MapPinIcon />} label="Address" value={tip.address || "None"} tone={tip.address ? "plain" : "empty"} />
      <PropertyFact icon={<CalendarIcon />} label="When" value={tip.date ? trackerDateText(tip.date) : "None"} tone={tip.date ? "plain" : "empty"} />
      <PropertyFact icon={<LinkIcon />} label="Link" value={tip.link ? <ProofLink url={tip.link} /> : "None"} tone={tip.link ? "plain" : "empty"} />
      <PropertyFact
        icon={<MailCheckIcon />}
        label="Sent by"
        value={<ContactLink value={tip.contactEmail} />}
        tip="They confirmed this address. Visitors never see it."
      />
      {tip.words ? (
        <PropertyLong icon={<MessageSquareTextIcon />} label="What they said">
          {tip.words}
        </PropertyLong>
      ) : null}
    </RequestRecord>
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

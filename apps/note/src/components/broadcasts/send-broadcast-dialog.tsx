import * as React from "react"
import { CalendarClockIcon, Loader2Icon, SendIcon } from "lucide-react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { DripSettingsFields } from "@/components/shared/drip-settings-fields"
import { Button } from "@/components/ui/button"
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
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  cancelBroadcastScheduleSend,
  countAudience,
  getBroadcastErrorMessage,
  scheduleBroadcastSend,
  sendBroadcastNow,
  sendTestEmail,
  updateBroadcast,
  type BroadcastDetail,
} from "@/lib/api/email/broadcasts"
import type { SegmentChoice } from "@/lib/api/people/contact-segments"
import {
  buttonsWithoutLink,
  type BroadcastAudienceFilter,
  type BroadcastBlock,
} from "@/lib/broadcasts/blocks"
import { plural } from "@/lib/format/plural"
import { testAddressProblem } from "@/lib/broadcasts/test-address"
import {
  estimateDripBatches,
  validateDripConfig,
  type DripConfig,
} from "@/lib/broadcasts/drip"
import { useErrorToast } from "@/lib/toast/error-toast"

/** The datetime-local value for "in about an hour", in the reader's own clock. */
function defaultScheduleValue() {
  const date = new Date(Date.now() + 60 * 60 * 1000)
  date.setMinutes(0, 0, 0)
  return toLocalInputValue(date)
}

function toLocalInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * How long this send will take, given who it is going to.
 *
 * Deliberately "at least": the estimate counts the waits between batches but
 * not the hours the newsletter is asleep, so an overnight gap makes the real
 * answer much longer. Saying "about 4 hours" and taking three days would be
 * worse than not saying it.
 */
function describeHowLong(drip: DripConfig, recipients: number) {
  const { batches, minutes } = estimateDripBatches(drip, recipients)
  if (batches === 1) return "That all fits in one batch, so it goes out in one go."

  const spread =
    minutes < 90
      ? `${minutes} minutes`
      : minutes < 60 * 36
        ? `${Math.round(minutes / 60)} hours`
        : `${Math.round(minutes / (60 * 24))} days`
  const hours = drip.windows.length > 0 ? ", plus any time spent waiting for your sending hours" : ""

  return `About ${batches} batches, taking at least ${spread}${hours}.`
}

type AudienceKind = BroadcastAudienceFilter["kind"]

/** What each audience is called in the dropdown. */
const audienceKindLabels: Record<AudienceKind, string> = {
  all: "Everyone on the list",
  tags: "Only certain tags",
  segment: "A saved segment",
}

/**
 * The audience as chosen, or `null` while it is only half chosen.
 *
 * Half chosen is deliberately **not** "everyone". "Only certain tags" with an
 * empty box, or a segment that has been deleted, must not quietly become the
 * whole list — that is the one mistake nobody can take back once it is sent.
 */
function audienceFrom(
  kind: AudienceKind,
  tagText: string,
  segmentId: string,
  segments: SegmentChoice[]
): BroadcastAudienceFilter | null {
  if (kind === "tags") {
    const tags = tagText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 25)
    return tags.length > 0 ? { kind: "tags", tags } : null
  }
  if (kind === "segment") {
    return segments.some((one) => one.id === segmentId)
      ? { kind: "segment", segmentId }
      : null
  }
  return { kind: "all" }
}

/**
 * What stops the send because of a button, named by the words on it so it can
 * be found in the email. `null` when every button has an address.
 */
function brokenButtonsWarning(blocks: BroadcastBlock[]) {
  const broken = buttonsWithoutLink(blocks)
  if (broken.length === 0) return null
  const names = broken.map((block) => `"${block.content.label || "Open"}"`)
  return broken.length === 1
    ? `The ${names[0]} button has no usable address. Give it one starting with https:// before sending.`
    : `${broken.length} buttons have no usable address: ${names.join(", ")}. Give each one starting with https:// before sending.`
}

/** Audience and pace save this long after the last change. */
const SAVE_DELAY_MS = 1200

type PendingSave = {
  audienceFilter?: BroadcastAudienceFilter
  dripConfig?: DripConfig
}

function initialTagText(broadcast: BroadcastDetail) {
  return broadcast.audienceFilter.kind === "tags"
    ? broadcast.audienceFilter.tags.join(", ")
    : ""
}

function initialSegmentId(broadcast: BroadcastDetail) {
  return broadcast.audienceFilter.kind === "segment"
    ? broadcast.audienceFilter.segmentId
    : ""
}

function SummaryRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{children}</span>
    </div>
  )
}

/**
 * The last thing between a draft and a lot of real inboxes.
 *
 * Everything irreversible is on this one screen: who it goes to and how many
 * that is, a way to send yourself a copy first, and when it goes.
 *
 * Who it goes to and how fast it goes out save themselves as they change
 * (Tyler, 4 Dec 2026: "the modal should automatically saved"), so closing
 * never asks about losing them. Timing and "Send at" are not kept: storing
 * them is scheduling the send, which only the footer button does.
 */
export function SendBroadcastDialog({
  open,
  onOpenChange,
  broadcast,
  segments,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  broadcast: BroadcastDetail
  /** Every saved segment this email can be aimed at, newest list from the page. */
  segments: SegmentChoice[]
  onUpdated: (broadcast: BroadcastDetail) => void
}) {
  const [audienceKind, setAudienceKind] = React.useState<AudienceKind>(
    broadcast.audienceFilter.kind
  )
  const [tagText, setTagText] = React.useState(initialTagText(broadcast))
  const [segmentId, setSegmentId] = React.useState(initialSegmentId(broadcast))
  // A count is kept against the audience it was made for. A count that failed
  // is kept the same way, so "it failed" never reads as "still counting".
  const [audienceCount, setAudienceCount] = React.useState<
    { key: string; total: number } | { key: string; failed: true } | null
  >(null)
  const [countTries, setCountTries] = React.useState(0)
  const [drip, setDrip] = React.useState<DripConfig>(broadcast.dripConfig)
  const [mode, setMode] = React.useState<"now" | "schedule">("now")
  const [scheduleValue, setScheduleValue] = React.useState(
    defaultScheduleValue()
  )
  const [testEmail, setTestEmail] = React.useState("")
  const [testInvalid, setTestInvalid] = React.useState(false)
  const [sendingTest, setSendingTest] = React.useState(false)
  // Pace fields that contradict each other, marked once a send was refused.
  const [dripMarked, setDripMarked] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  useErrorToast(error)

  // Start the form afresh each time it opens. Done during render, which is
  // React's own answer to this, rather than a setState inside an effect.
  const [wasOpen, setWasOpen] = React.useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      const openMode = broadcast.status === "scheduled" ? "schedule" : "now"
      const openSchedule = broadcast.scheduled_at
        ? toLocalInputValue(new Date(broadcast.scheduled_at))
        : scheduleValue
      setError(null)
      setAudienceKind(broadcast.audienceFilter.kind)
      setTagText(initialTagText(broadcast))
      setSegmentId(initialSegmentId(broadcast))
      setDrip(broadcast.dripConfig)
      setMode(openMode)
      setScheduleValue(openSchedule)
      setTestInvalid(false)
      setDripMarked(false)
      setAudienceCount(null)
    }
  }

  // The audience and pace change waiting to be saved, and the saves already
  // sent, one after another so they land in the order they were made.
  const pendingSave = React.useRef<PendingSave | null>(null)
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve())
  const onUpdatedRef = React.useRef(onUpdated)
  React.useEffect(() => {
    onUpdatedRef.current = onUpdated
  })

  const flushSave = React.useCallback(() => {
    clearTimeout(saveTimer.current)
    const patch = pendingSave.current
    pendingSave.current = null
    if (patch) {
      saveQueue.current = saveQueue.current.then(async () => {
        try {
          onUpdatedRef.current(
            await updateBroadcast({ broadcastId: broadcast.id, ...patch })
          )
        } catch (saveError) {
          setError(getBroadcastErrorMessage(saveError))
        }
      })
    }
    return saveQueue.current
  }, [broadcast.id])

  // A change still waiting when the window goes away is saved, not dropped.
  React.useEffect(() => () => void flushSave(), [flushSave])

  /** Save once the changes stop. `undefined` takes that part back out. */
  const scheduleSave = (patch: PendingSave) => {
    const next = { ...pendingSave.current, ...patch }
    if (next.audienceFilter === undefined) delete next.audienceFilter
    if (next.dripConfig === undefined) delete next.dripConfig
    pendingSave.current = Object.keys(next).length > 0 ? next : null
    clearTimeout(saveTimer.current)
    if (pendingSave.current) {
      saveTimer.current = setTimeout(() => void flushSave(), SAVE_DELAY_MS)
    }
  }

  // A half-chosen audience is not saved, and neither is the last one it
  // replaced, so the next opening shows what is really stored.
  const chooseAudience = (kind: AudienceKind, text: string, id: string) => {
    setAudienceKind(kind)
    setTagText(text)
    setSegmentId(id)
    scheduleSave({
      audienceFilter: audienceFrom(kind, text, id, segments) ?? undefined,
    })
  }

  const chosenSegment = segments.find((one) => one.id === segmentId) ?? null

  /** The audience as it stands, or `null` while it is only half chosen. */
  const audienceFilter = React.useMemo(
    () => audienceFrom(audienceKind, tagText, segmentId, segments),
    [audienceKind, tagText, segmentId, segments]
  )

  const buttonsWarning = brokenButtonsWarning(broadcast.blocks)

  // Recount whenever the chosen audience changes, so the number on screen is
  // always the number that would actually be mailed. The count is stored
  // against the audience it was counted for, so a stale number is simply not
  // shown rather than having to be cleared before each new count.
  const filterKey = audienceFilter ? JSON.stringify(audienceFilter) : null
  React.useEffect(() => {
    if (!open || filterKey === null) return
    let active = true
    countAudience(JSON.parse(filterKey) as BroadcastAudienceFilter)
      .then((data) => {
        if (active) setAudienceCount({ key: filterKey, total: data.total })
      })
      .catch(() => {
        if (active) setAudienceCount({ key: filterKey, failed: true })
      })
    return () => {
      active = false
    }
  }, [open, filterKey, countTries])

  const countForThisAudience =
    filterKey !== null && audienceCount?.key === filterKey ? audienceCount : null
  const countedTotal =
    countForThisAudience && "total" in countForThisAudience
      ? countForThisAudience.total
      : null
  const countFailed =
    countForThisAudience !== null && "failed" in countForThisAudience

  const countAgain = () => {
    setAudienceCount(null)
    setCountTries((tries) => tries + 1)
  }

  /** Why there is no number yet, when the audience is not finished. */
  const audienceGap =
    audienceKind === "tags"
      ? "Add at least one tag and this will say how many people that is."
      : segmentId
        ? "That segment has been deleted. Pick another one."
        : "Pick a segment and this will say how many people are in it."

  const from = broadcast.fromName
    ? `${broadcast.fromName} (workspace address)`
    : "The workspace default"

  const handleSendTest = async () => {
    if (sendingTest) return
    // Said, not greyed out: an empty or mistyped box says what is wrong.
    const problem = testAddressProblem(testEmail)
    setTestInvalid(problem !== null)
    if (problem) {
      setError(problem)
      return
    }
    setSendingTest(true)
    setError(null)
    try {
      const result = await sendTestEmail(broadcast.id, testEmail.trim())
      if (!result.ok) setError(result.error ?? "We could not send the test copy.")
    } catch (testError) {
      setError(getBroadcastErrorMessage(testError))
    } finally {
      setSendingTest(false)
    }
  }

  const handleConfirm = async () => {
    // Said here rather than by greying out the button, so whoever pressed it
    // is told what is missing instead of being left guessing.
    if (audienceFilter === null) {
      setError(audienceGap)
      return
    }

    if (buttonsWarning) {
      setError(buttonsWarning)
      return
    }

    const dripProblem = validateDripConfig(drip)
    if (dripProblem) {
      setDripMarked(true)
      setError(dripProblem)
      return
    }

    if (mode === "schedule" && Number.isNaN(new Date(scheduleValue).getTime())) {
      setError("Pick a day and time to send it first.")
      return
    }

    // Nothing leaves until this window has said how many people get it. A
    // count still running or one that failed both mean that number is unknown.
    if (countedTotal === null) {
      setError("Wait for the count, or press Try again.")
      return
    }

    setBusy(true)
    setError(null)
    // The save below carries every choice, so a waiting one is dropped, and
    // one already on its way lands first: arriving after the send started it
    // would be refused as editing a newsletter that is sending.
    clearTimeout(saveTimer.current)
    pendingSave.current = null
    await saveQueue.current
    try {
      // Save the chosen audience and pace before sending, so what goes out
      // matches what this screen just said it would.
      await updateBroadcast({
        broadcastId: broadcast.id,
        audienceFilter,
        dripConfig: drip,
      })
      const updated =
        mode === "now"
          ? await sendBroadcastNow(broadcast.id)
          : await scheduleBroadcastSend(
              broadcast.id,
              new Date(scheduleValue).toISOString()
            )
      onUpdated(updated)
      onOpenChange(false)
    } catch (confirmError) {
      setError(getBroadcastErrorMessage(confirmError))
    } finally {
      setBusy(false)
    }
  }

  const handleCancelSchedule = async () => {
    setBusy(true)
    setError(null)
    await flushSave()
    try {
      const updated = await cancelBroadcastScheduleSend(broadcast.id)
      onUpdated(updated)
      onOpenChange(false)
    } catch (cancelError) {
      setError(getBroadcastErrorMessage(cancelError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      open={open}
      dirty={false}
      busy={busy}
      onClose={() => {
        void flushSave()
        onOpenChange(false)
      }}
    >
      {(requestClose) => (
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Review and send</DialogTitle>
          <DialogDescription>
            Check who this goes to before it leaves. Once it starts, the only
            way to stop it is Pause.
          </DialogDescription>
        </DialogHeader>
        <form
          // The form sits between the window and its scrolling body, so it
          // has to pass the window's height down or the body never scrolls
          // and the bottom of the window is cut off.
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void handleConfirm()
          }}
          // A browser treats Enter in any box as pressing the form's one
          // submit button, which here mails the whole audience. So Enter in a
          // box never submits: the newsletter only goes from the footer button.
          // The test box's own Enter is handled on the box, before this.
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault()
            }
          }}
        >
        <DialogBody>
          {/* Every card folds, and this browser remembers each one. The
              button warning is this card's note rather than its body, so it
              still shows while folded. */}
          <CollapsibleSettingsCard
            storageId="send-what-goes-out"
            size="sm"
            title="What goes out"
            description={
              buttonsWarning ? (
                <span className="text-destructive">{buttonsWarning}</span>
              ) : undefined
            }
          >
              <SummaryRow label="Subject">
                {broadcast.subject || (
                  <span className="text-destructive">No subject yet</span>
                )}
              </SummaryRow>
              <SummaryRow label="From">{from}</SummaryRow>
              <SummaryRow label="Blocks">{broadcast.blocks.length}</SummaryRow>
          </CollapsibleSettingsCard>

          <CollapsibleSettingsCard storageId="send-who-gets-it" size="sm" title="Who gets it">
              <div className="grid gap-4">
                <div className="grid gap-1">
                  <Label htmlFor="send-audience">Audience</Label>
                  <Select
                    value={audienceKind}
                    onValueChange={(value) =>
                      chooseAudience(value as AudienceKind, tagText, segmentId)
                    }
                  >
                    <SelectTrigger id="send-audience">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {(
                        Object.keys(audienceKindLabels) as AudienceKind[]
                      ).map((kind) => (
                        <SelectItem key={kind} value={kind}>
                          {audienceKindLabels[kind]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {audienceKind === "tags" ? (
                  <div className="grid gap-1">
                    <FieldLabel
                      htmlFor="send-tags"
                      hint="Separate them with commas. Anyone with at least one of them gets it."
                    >
                      Tags
                    </FieldLabel>
                    <Input
                      id="send-tags"
                      value={tagText}
                      placeholder="customers, beta"
                      onChange={(event) =>
                        chooseAudience(audienceKind, event.target.value, segmentId)
                      }
                    />
                  </div>
                ) : null}
                {audienceKind === "segment" ? (
                  segments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      You have not saved any segments yet. Build one on the
                      Segments page, then come back here.
                    </p>
                  ) : (
                    <div className="grid gap-1">
                      <FieldLabel
                        htmlFor="send-segment"
                        hint="Only people still on the list get it, whatever the segment says."
                      >
                        Segment
                      </FieldLabel>
                      {/* The chosen one rather than the stored id, so a segment
                          that has been deleted shows the placeholder instead of
                          quietly handing the dropdown back its own control. */}
                      <Select
                        value={chosenSegment?.id ?? ""}
                        onValueChange={(value) =>
                          chooseAudience(audienceKind, tagText, value)
                        }
                      >
                        <SelectTrigger id="send-segment">
                          <SelectValue placeholder="Pick a segment" />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          {segments.map((one) => (
                            <SelectItem key={one.id} value={one.id}>
                              {one.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )
                ) : null}
                <div className="grid gap-1">
                  {audienceFilter === null ? (
                    <p
                      className={
                        audienceKind === "segment" && segmentId
                          ? "text-sm text-destructive"
                          : "text-sm text-muted-foreground"
                      }
                    >
                      {audienceGap}
                    </p>
                  ) : (
                    <>
                      {countFailed ? (
                        // The button sits beside the red line, not in it, so
                        // it keeps the ordinary outline colour.
                        <div className="flex flex-wrap items-center gap-2">
                          <InlineError>We could not count who gets this.</InlineError>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={countAgain}
                          >
                            Try again
                          </Button>
                        </div>
                      ) : (
                      <p className="text-sm">
                        {countedTotal === null
                          ? "Counting…"
                          : countedTotal === 0
                            ? "Nobody matches that yet."
                            : `${countedTotal.toLocaleString()} ${plural(countedTotal, "person", "people")} will get this.`}
                      </p>
                      )}
                      {countFailed ? null : (
                      <p className="text-sm text-muted-foreground">
                        That is who matches right now. It is worked out again for
                        every batch, so anyone who opts out partway through stops
                        getting it.
                      </p>
                      )}
                    </>
                  )}
                </div>
              </div>
          </CollapsibleSettingsCard>

          <CollapsibleSettingsCard storageId="send-test-first" size="sm" title="Send yourself one first">
              <div className="grid gap-1">
                <Label htmlFor="send-test-email">Your address</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="send-test-email"
                    type="email"
                    value={testEmail}
                    aria-invalid={testInvalid || undefined}
                    placeholder="you@example.com"
                    onChange={(event) => {
                      setTestEmail(event.target.value)
                      setTestInvalid(false)
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      // Enter here sends the test copy, as the button beside
                      // it does, and never the newsletter itself.
                      event.preventDefault()
                      void handleSendTest()
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={sendingTest}
                    onClick={() => void handleSendTest()}
                  >
                    {sendingTest ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : null}
                    Send test
                  </Button>
                </div>
              </div>
          </CollapsibleSettingsCard>

          <CollapsibleSettingsCard storageId="send-when" size="sm" title="When">
              <div className="grid gap-4">
                <div className="grid gap-1">
                  <Label htmlFor="send-mode">Timing</Label>
                  <Select
                    value={mode}
                    onValueChange={(value) =>
                      setMode(value as "now" | "schedule")
                    }
                  >
                    <SelectTrigger id="send-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="now">Send it now</SelectItem>
                      <SelectItem value="schedule">Send it later</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {mode === "schedule" ? (
                  <div className="grid gap-1">
                    <FieldLabel
                      htmlFor="send-schedule-at"
                      hint="That is your own clock, not the server's."
                    >
                      Send at
                    </FieldLabel>
                    <Input
                      id="send-schedule-at"
                      type="datetime-local"
                      value={scheduleValue}
                      onChange={(event) => setScheduleValue(event.target.value)}
                    />
                  </div>
                ) : null}
              </div>
          </CollapsibleSettingsCard>

          <CollapsibleSettingsCard
            storageId="send-how-fast"
            size="sm"
            title="How fast it goes out"
            description="Starts from your workspace default. Changing it here only affects this newsletter."
          >
              <DripSettingsFields
                idPrefix="send-drip"
                value={drip}
                onChange={(next) => {
                  setDrip(next)
                  // Settings that contradict each other are not saved; Send
                  // says why when it is pressed.
                  const clash = validateDripConfig(next)
                  if (!clash) setDripMarked(false)
                  scheduleSave({ dripConfig: clash ? undefined : next })
                }}
                markClashes={dripMarked}
                disabled={busy}
              />
              {drip.enabled && countedTotal !== null && countedTotal > 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {describeHowLong(drip, countedTotal)}
                </p>
              ) : null}
          </CollapsibleSettingsCard>

        </DialogBody>
        <DialogFooter>
          {/* Hard left, so the button that calls the whole thing off can never
              be mistaken for the one that sends it. Cancel stays directly left
              of the primary. */}
          {broadcast.status === "scheduled" ? (
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              disabled={busy}
              onClick={() => void handleCancelSchedule()}
            >
              Do not send it
            </Button>
          ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={requestClose}
          >
            Close
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : mode === "now" ? (
              <SendIcon className="size-4" />
            ) : (
              <CalendarClockIcon className="size-4" />
            )}
            {mode === "now" ? "Send it now" : "Schedule it"}
          </Button>
        </DialogFooter>
        </form>
      </DialogContent>
      )}
    </FormDialog>
  )
}

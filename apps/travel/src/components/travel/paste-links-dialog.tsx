import * as React from "react"
import { CircleAlertIcon, CircleCheckIcon, CircleMinusIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { addActivityFromLink } from "@/lib/api/travel/maps-link"
import { getTravelErrorMessage, isAlreadyOnTrip, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { findMapsLinks, MAPS_LINKS_MAX } from "@/lib/travel/maps-links"
import { showErrorToast } from "@/lib/toast/error-toast"

type Outcome =
  | { link: string; kind: "made"; id: string; title: string; photo: boolean; notSaved?: string }
  | { link: string; kind: "failed"; reason: string }
  /** Already on the trip, so no card was made (More Travel features part 3: "Skip it, say where"). */
  | { link: string; kind: "skipped"; reason: string }

/**
 * Paste Maps links (Travel features part 6; Tyler, 3 Nov 2026: "Ideas, wait
 * for photos"). Up to 20 Google Maps links, one per line or mixed into other
 * text, each become a card in the trip's Ideas. They are filled one at a time,
 * so every one gets its photo and nobody else waits behind a long paste. The
 * window shows each card as it lands. Closing it stops the rest and keeps what
 * was made. A link that can't be read makes no card and is listed with why.
 * Once the paste is over, a click on a place's name closes the window and opens
 * it (Travel polish 6, part 28); during it, closing would stop the rest.
 * "Save them to Places too" keeps each place as it lands (Travel features 11,
 * part 35). When one can't be kept, its card stays and a line says how many.
 */
export function PasteLinksDialog({
  open,
  tripId,
  onClose,
  onLanded,
  onOpenActivity,
}: {
  open: boolean
  tripId: string
  onClose: () => void
  /** A card was made; the trip reloads so it shows on the board. */
  onLanded: (activityId: string) => Promise<void>
  /** A place's name was clicked; the window has closed. */
  onOpenActivity: (activityId: string) => void
}) {
  const [text, setText] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [alsoSave, setAlsoSave] = React.useState(false)
  const [outcomes, setOutcomes] = React.useState<Outcome[]>([])
  // The links of the paste the window shows, none before Add places.
  const [links, setLinks] = React.useState<string[]>([])
  const [running, setRunning] = React.useState(false)
  const [stoppedFor, setStoppedFor] = React.useState<string | null>(null)
  // Which paste the window shows. Closing it moves this on, so a paste still
  // going ends after the link it is on and never writes into a later one.
  const current = React.useRef(0)
  // Stop: the paste ends after the link it is on, and the window stays on it.
  const stopping = React.useRef(false)
  // The same, for the button to show (Travel polish 6, part 17).
  const [stopAsked, setStopAsked] = React.useState(false)
  const found = findMapsLinks(text)
  const total = links.length
  const started = total > 0

  // Each opening starts with an empty box.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setText("")
      setAlsoSave(false)
      setInvalid(false)
      setOutcomes([])
      setLinks([])
      setStoppedFor(null)
    }
  }

  function close() {
    // A paste still going stops after the link it is on; what was made stays.
    current.current += 1
    onClose()
  }

  async function start() {
    if (found.length === 0) {
      setInvalid(true)
      showErrorToast("Paste one or more Google Maps links first. Copy each from Share in Google Maps.")
      return
    }
    if (found.length > MAPS_LINKS_MAX) {
      setInvalid(true)
      showErrorToast(`One paste takes at most ${MAPS_LINKS_MAX} links. This one has ${found.length}.`)
      return
    }
    const mine = (current.current += 1)
    const isCurrent = () => current.current === mine
    stopping.current = false
    setStopAsked(false)
    setRunning(true)
    setLinks(found)
    setStoppedFor(null)
    setOutcomes([])
    for (const link of found) {
      if (!isCurrent() || stopping.current) break
      try {
        const made = await addActivityFromLink(tripId, link, alsoSave)
        await onLanded(made.id)
        if (isCurrent()) setOutcomes((was) => [...was, { link, kind: "made", id: made.id, title: made.title, photo: made.photo, notSaved: made.notSaved }])
      } catch (error) {
        if (!isCurrent()) break
        const reason = getTravelErrorMessage(error)
        // The 60 fills in 10 minutes, or the day's 100 Google lookups (Travel features 4, part 4), are used up:
        // every link after this would fail the same way. The server's own sentence is checked, since the one
        // shown for the lookups names a time.
        const sent = error instanceof Error ? error.message : ""
        if (sent === TRAVEL_ERRORS.tooManySearches || sent === TRAVEL_ERRORS.googleLimit) {
          setStoppedFor(reason)
          break
        }
        setOutcomes((was) => [...was, { link, kind: isAlreadyOnTrip(reason) ? "skipped" : "failed", reason }])
      }
    }
    if (isCurrent()) setRunning(false)
  }

  const made = outcomes.filter((outcome) => outcome.kind === "made").length
  // Made, and not kept in Places as asked. They all have the same reason, such as Places being full.
  const unsaved = outcomes.flatMap((outcome) => (outcome.kind === "made" && outcome.notSaved ? [outcome.notSaved] : []))
  const done = started && !running
  // Failed, or never tried because the paste stopped. One already on the trip has its card, so it stays out.
  const settled = new Set(outcomes.flatMap((outcome) => (outcome.kind === "failed" ? [] : [outcome.link])))
  const leftOver = links.filter((link) => !settled.has(link))

  /** The links with no card, back in the box for another go (Travel polish 5, part 8). */
  function putBack() {
    setText(leftOver.join("\n"))
    setInvalid(false)
    setOutcomes([])
    setLinks([])
    setStoppedFor(null)
  }

  return (
    <FormDialog open={open} dirty={!started && text.trim().length > 0} onClose={close}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Paste Maps links</DialogTitle>
            <DialogDescription>
              Each Google Maps link becomes a place in Ideas, with its name, address and photo.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {started ? (
              <Card size="sm">
                <CardHeader>
                  <CardTitle aria-live="polite">
                    {running ? `Adding ${Math.min(outcomes.length + 1, total)} of ${total}` : `Added ${made} of ${total}`}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <ul className="grid gap-1.5 text-sm">
                    {outcomes.map((outcome) => (
                      <li key={outcome.link} className="flex min-w-0 items-start gap-2">
                        {outcome.kind === "made" ? (
                          <>
                            <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="min-w-0">
                              {done ? (
                                <button
                                  type="button"
                                  className="rounded text-left font-medium underline underline-offset-2 hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                  onClick={() => {
                                    close()
                                    onOpenActivity(outcome.id)
                                  }}
                                >
                                  {outcome.title}
                                </button>
                              ) : (
                                <span className="font-medium">{outcome.title}</span>
                              )}
                              {outcome.photo ? null : (
                                <span className="text-muted-foreground"> · no photo</span>
                              )}
                            </span>
                          </>
                        ) : outcome.kind === "skipped" ? (
                          <>
                            <CircleMinusIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="min-w-0 text-muted-foreground">Skipped: {outcome.reason}</span>
                          </>
                        ) : (
                          <>
                            <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                            <span className="grid min-w-0">
                              <span className="truncate text-muted-foreground">{outcome.link}</span>
                              <span className="text-destructive">{outcome.reason}</span>
                            </span>
                          </>
                        )}
                      </li>
                    ))}
                    {running ? (
                      <li className="flex items-center gap-2 text-muted-foreground">
                        <Loader2Icon className="size-4 animate-spin" aria-hidden />
                        Reading the next link. Each takes a few seconds.
                      </li>
                    ) : null}
                  </ul>
                  {unsaved.length ? (
                    <p className="text-sm text-destructive">
                      {unsaved.length === 1 ? "1 place wasn't" : `${unsaved.length} places weren't`} saved to Places. {unsaved[0]}
                    </p>
                  ) : null}
                  {stoppedFor ? (
                    <p className="text-sm text-destructive">
                      Stopped after {made} of {total}. {stoppedFor}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            ) : (
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Links</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <Label htmlFor="paste-links-text">Google Maps links</Label>
                  <Textarea
                    id="paste-links-text"
                    value={text}
                    rows={6}
                    placeholder={"https://maps.app.goo.gl/…\nhttps://maps.app.goo.gl/…"}
                    aria-invalid={invalid || undefined}
                    onChange={(event) => {
                      setText(event.target.value)
                      setInvalid(false)
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    {found.length === 0
                      ? `Up to ${MAPS_LINKS_MAX} links, one per line or anywhere in the text.`
                      : found.length === 1
                        ? "1 link found."
                        : `${found.length} links found.`}
                  </p>
                  <div className="flex items-center gap-2">
                    <Checkbox id="paste-links-save" checked={alsoSave} onCheckedChange={(on) => setAlsoSave(on === true)} />
                    <Label htmlFor="paste-links-save">Save them to Places too</Label>
                  </div>
                </CardContent>
              </Card>
            )}
          </DialogBody>
          <DialogFooter>
            {done ? (
              <>
                {leftOver.length ? (
                  <Button type="button" variant="outline" onClick={putBack}>
                    {leftOver.length === 1 ? "Put 1 link back" : `Put ${leftOver.length} links back`}
                  </Button>
                ) : null}
                <Button type="button" onClick={close}>
                  Done
                </Button>
              </>
            ) : running ? (
              <Button
                type="button"
                variant="outline"
                disabled={stopAsked}
                onClick={() => {
                  stopping.current = true
                  setStopAsked(true)
                }}
              >
                {stopAsked ? <Loader2Icon className="size-4 animate-spin" aria-hidden /> : null}
                {stopAsked ? "Stopping after this one" : "Stop after this one"}
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="button" onClick={() => void start()}>
                  Add places
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

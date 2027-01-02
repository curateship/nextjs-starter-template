import * as React from "react"
import { CheckIcon, Loader2Icon, MapPinIcon, SearchIcon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  findOnBallot,
  getBallotErrorMessage,
  sendBallot,
  type BallotListing,
  type BallotStretch,
  type PublicAwardPage,
} from "@/lib/api/directory/awards"
import { BALLOT_FIRST_PLACES, listOfWords } from "@/lib/directory/awards"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { SIGN_UP_EMAIL_MAX, SIGN_UP_TRAP } from "@/lib/events/sign-up-fields"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The ballot on an award's page while voting is open (Tyler's picks,
 * 13 Dec 2026; laid out again on 14 Dec 2026 after "the Ui/ux for the voting
 * page makes no sense").
 *
 * One card per question lists the places on its ballot, A to Z, with a photo
 * and where each one is: the first six show, Show more brings the rest, and a
 * search box narrows a long ballot. Tapping a place picks it with a tick and
 * the list stays open (Tyler, 14 Dec 2026: "selecting a venue should not make
 * evrything else disapear"): tapping another moves the pick. Unselect in the
 * card's header, or tapping the picked one again, takes it off (Tyler: "theres
 * no ability to unselect"); answering a question is optional. The last card
 * asks for the email, says in plain words how the vote is proved, holds the
 * newsletter box (unticked) and sends. Nothing counts until the link emailed
 * is tapped. The card after sending can send the same picks again, or go back
 * to the ballot with everything kept to use another email.
 *
 * An owner's "Vote for us" link arrives with their place already picked, and
 * a line above the ballot says so.
 */
export function AwardBallot({
  awardId,
  questions,
  picked,
  siteName,
}: {
  awardId: string
  questions: PublicAwardPage["questions"]
  picked: PublicAwardPage["picked"]
  siteName: string
}) {
  const [picks, setPicks] = React.useState<Record<string, BallotListing>>(picked)
  const [email, setEmail] = React.useState("")
  const me = useKnownVisitor((who) => setEmail((was) => was || who.email))
  const [newsletter, setNewsletter] = React.useState(false)
  const [trap, setTrap] = React.useState("")
  const boxes = useLeftBoxes<"email">()
  const [sending, setSending] = React.useState(false)
  const [sent, setSent] = React.useState<{ email: string; votes: number; again: boolean } | null>(null)
  /** Back from "Use another email", so the cursor starts in the email box. */
  const [changingEmail, setChangingEmail] = React.useState(false)

  const emailProblem = boxes.shown(looksLikeEmail(email) ? {} : { email: "Enter a valid email address." }).email ?? null
  const chosen = questions.filter((question) => picks[question.id])

  // The owner's link picks one place, in every question it is on the ballot for.
  const invited = Object.values(picked)[0] ?? null
  const invitedIn = questions.filter((question) => picked[question.id]).map((question) => question.title)

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    if (chosen.length === 0) {
      showErrorToast("Pick a place in at least one category.")
      return
    }
    if (!looksLikeEmail(email)) {
      document.getElementById("ballot-email")?.focus()
      return
    }
    // The line from the last "Send it again" goes while this one is on its way.
    setSent((was) => was && { ...was, again: false })
    setSending(true)
    try {
      const result = await sendBallot({
        awardId,
        picks: chosen.map((question) => ({ questionId: question.id, listingId: picks[question.id]!.id })),
        email,
        newsletter,
        trap,
      })
      if (result.sent) setSent((was) => ({ email: result.email, votes: chosen.length, again: was !== null }))
      else showErrorToast(result.problem)
    } catch (error) {
      showErrorToast(getBallotErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <Card role="status" aria-labelledby="ballot-sent-title">
        <CardHeader>
          <CardTitle id="ballot-sent-title">Check your email</CardTitle>
          <CardDescription>
            We sent a link to {sent.email}. {sent.votes === 1 ? "Your vote counts" : "Your votes count"} once you tap it.
            The winners show on this page when voting closes.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={sending} onClick={() => void send()}>
            {sending ? <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> : null}
            Send it again
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={sending}
            onClick={() => {
              dismissErrorToast()
              setChangingEmail(true)
              setSent(null)
            }}
          >
            Use another email
          </Button>
          {sent.again ? (
            <p className="basis-full text-sm text-muted-foreground">Sent again to {sent.email}. Either link works.</p>
          ) : null}
        </CardContent>
      </Card>
    )
  }

  return (
    <form
      className="grid"
      style={{ gap: pageGutter }}
      noValidate
      aria-label="Your ballot"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      {invited && invitedIn.length ? (
        <Card size="sm">
          <CardContent>
            <p className="text-sm">
              <span className="font-medium">{invited.title}</span> asked for your vote in {listOfWords(invitedIn)}.{" "}
              {invitedIn.length === 1 ? "It's already picked below" : "It's already picked in each one below"}, and you
              can change it.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <ol className="grid" style={{ gap: pageGutter }}>
        {questions.map((question) => (
          <li key={question.id}>
            <QuestionCard
              awardId={awardId}
              question={question}
              pick={picks[question.id] ?? null}
              disabled={sending}
              onPick={(listing) =>
                setPicks((was) => {
                  const next = { ...was }
                  if (listing) next[question.id] = listing
                  else delete next[question.id]
                  return next
                })
              }
            />
          </li>
        ))}
      </ol>

      <Card className="relative">
        <CardHeader>
          <CardTitle>Confirm with your email</CardTitle>
          <CardDescription>
            We email you a link, and your {chosen.length === 1 ? "vote counts" : "votes count"} once you tap it. One vote
            per email in each category.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {/* A box no person sees or reaches. A bot fills every box it finds,
              and the server throws away anything that arrives with this one
              filled. */}
          <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden">
            <label htmlFor="ballot-trap">Leave this empty</label>
            <input
              id="ballot-trap"
              name={SIGN_UP_TRAP}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
            />
          </div>
          {/* The same columns as the places above, so the box lines up with
              them instead of running the whole width of the page. */}
          <div className={placeColumns}>
            <div className="relative grid gap-2">
              <FieldLabel htmlFor="ballot-email">Your email</FieldLabel>
              <Input
                id="ballot-email"
                type="email"
                autoComplete="email"
                maxLength={SIGN_UP_EMAIL_MAX}
                value={email}
                autoFocus={changingEmail}
                disabled={sending}
                aria-invalid={Boolean(emailProblem)}
                aria-describedby={emailProblem ? "ballot-email-problem" : undefined}
                onBlur={() => boxes.leave("email")}
                onChange={(event) => setEmail(event.target.value)}
              />
              <FieldProblem id="ballot-email" problem={emailProblem} />
              <OtherEmailNote who={me} email={email} />
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Checkbox
              id="ballot-newsletter"
              checked={newsletter}
              disabled={sending}
              onCheckedChange={(value) => setNewsletter(value === true)}
            />
            <Label htmlFor="ballot-newsletter" className="text-sm leading-5 font-normal">
              Send me {siteName}'s newsletter too
            </Label>
          </div>
          <Button type="submit" disabled={sending} className="w-fit">
            {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {chosen.length > 1 ? `Send my ${chosen.length} votes` : "Send my vote"}
          </Button>
        </CardContent>
      </Card>
    </form>
  )
}

/** How long to wait after the last letter before asking the server. */
const SEARCH_PAUSE_MS = 200

/** One place a line on a phone, two across from 640px, three from 1024px. */
const placeColumns = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3"

/**
 * One question: its places A to Z, or the one picked. The order is the
 * alphabet, so it says nothing about how anybody voted.
 */
function QuestionCard({
  awardId,
  question,
  pick,
  disabled,
  onPick,
}: {
  awardId: string
  question: PublicAwardPage["questions"][number]
  pick: BallotListing | null
  disabled: boolean
  onPick: (listing: BallotListing | null) => void
}) {
  const searchId = `ballot-question-${question.id}`
  const titleId = `${searchId}-title`
  const [query, setQuery] = React.useState("")
  const [list, setList] = React.useState<BallotStretch>(() => firstStretch(question))
  const [loading, setLoading] = React.useState<"search" | "more" | null>(null)
  const latest = React.useRef(0)
  const typed = query.trim()

  // A search replaces the list; an emptied box puts the first places back.
  React.useEffect(() => {
    const ask = ++latest.current
    if (!typed) {
      setList(firstStretch(question))
      setLoading(null)
      return
    }
    setLoading("search")
    const timer = window.setTimeout(() => {
      findOnBallot({ awardId, questionId: question.id, query: typed, offset: 0 })
        .then((found) => {
          if (ask === latest.current) setList(found)
        })
        .catch((error: unknown) => {
          if (ask === latest.current) showErrorToast(getBallotErrorMessage(error))
        })
        .finally(() => {
          if (ask === latest.current) setLoading(null)
        })
    }, SEARCH_PAUSE_MS)
    return () => window.clearTimeout(timer)
  }, [awardId, question, typed])

  function showMore() {
    const ask = ++latest.current
    setLoading("more")
    findOnBallot({ awardId, questionId: question.id, query: typed, offset: list.places.length })
      .then((found) => {
        if (ask !== latest.current) return
        setList((was) => {
          const seen = new Set(was.places.map((place) => place.id))
          return { places: [...was.places, ...found.places.filter((place) => !seen.has(place.id))], more: found.more }
        })
      })
      .catch((error: unknown) => {
        if (ask === latest.current) showErrorToast(getBallotErrorMessage(error))
      })
      .finally(() => {
        if (ask === latest.current) setLoading(null)
      })
  }

  const left = question.ballot - list.places.length
  // The pick always shows, first, even when it is further down the alphabet
  // than the list has reached or the search leaves it out.
  const shown = pick && !list.places.some((place) => place.id === pick.id) ? [pick, ...list.places] : list.places

  return (
    <Card aria-labelledby={titleId} role="group">
      <CardHeader>
        <CardTitle id={titleId}>{question.title}</CardTitle>
        <CardDescription>
          {pick
            ? `Your pick: ${pick.title}.`
            : question.ballot === 0
              ? "There is nobody on this ballot yet."
              : question.ballot === 1
                ? "Pick the one place on the ballot."
                : `Pick one of ${question.ballot} places.`}
        </CardDescription>
        {pick ? (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={`Unselect ${pick.title} for ${question.title}`}
              onClick={() => onPick(null)}
            >
              Unselect
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      {question.ballot === 0 ? null : (
        <CardContent className="grid gap-4">
          {/* A short ballot shows whole, so it needs no search. */}
          {question.ballot > BALLOT_FIRST_PLACES ? (
            <div className={placeColumns}>
              <div className="relative">
                <Label htmlFor={searchId} className="sr-only">
                  Search the {question.title} ballot
                </Label>
                <SearchIcon
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id={searchId}
                  type="search"
                  className="pr-8 pl-8"
                  placeholder={`Search ${question.ballot} places`}
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {loading === "search" ? (
                  <Loader2Icon
                    className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          <div aria-live="polite" className="grid gap-4">
            {shown.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {loading === "search" ? "Looking…" : `Nothing on the ${question.title} ballot matches "${typed}".`}
              </p>
            ) : (
              <ul className={placeColumns} aria-label={`Places on the ${question.title} ballot`}>
                {shown.map((place) => {
                  const picked = place.id === pick?.id
                  return (
                    <li key={place.id} className="min-w-0">
                      <button
                        type="button"
                        disabled={disabled}
                        aria-pressed={picked}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
                          picked && "border-primary",
                          focusRing
                        )}
                        onClick={() => onPick(picked ? null : place)}
                      >
                        <PlaceFace place={place} />
                        {picked ? (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <CheckIcon className="size-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {list.more ? (
              <Button type="button" variant="outline" className="w-fit" disabled={loading === "more"} onClick={showMore}>
                {loading === "more" ? <Loader2Icon className="size-4 animate-spin" /> : null}
                {typed || left <= 0 ? "Show more" : `Show more (${left} left)`}
              </Button>
            ) : null}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

function firstStretch(question: PublicAwardPage["questions"][number]): BallotStretch {
  return { places: question.first, more: question.ballot > question.first.length }
}

/** A place's photo, name and where it is, as the ballot draws it. */
function PlaceFace({ place }: { place: BallotListing }) {
  return (
    <>
      {place.image ? (
        <img
          src={place.image}
          srcSet={mediaImageSrcSet(place.image)}
          sizes="48px"
          alt=""
          loading="lazy"
          className="size-12 shrink-0 rounded-md object-cover"
        />
      ) : (
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
          <MapPinIcon className="size-4 text-muted-foreground" />
        </span>
      )}
      <span className="grid min-w-0 flex-1">
        <span className="text-sm font-medium wrap-anywhere">{place.title}</span>
        {place.area ? <span className="truncate text-xs text-muted-foreground">{place.area}</span> : null}
      </span>
    </>
  )
}

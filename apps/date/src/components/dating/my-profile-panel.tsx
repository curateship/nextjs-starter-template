import * as React from "react"
import { BeakerIcon, ClockIcon, Loader2Icon, ScanSearchIcon, SmartphoneIcon, SparklesIcon, UserRoundIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { readMyProfile, reviewMyProfile, type DatingDashboard } from "@/lib/api/dating/dashboard"
import { applyProfileSuggestion, startFirstPhotoTest, stopFirstPhotoTest, undoProfileApply } from "@/lib/api/dating/own-profile"
import { datingErrorMessage } from "@/lib/dating/errors"
import { effectWords } from "@/lib/dating/insights"
import { changeKey, sameWords, type ProfileSuggestion } from "@/lib/dating/own-profile"
import { formatRecentDay } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"

import { PhotoGrid } from "./photo-grid"
import { DatingPicture } from "./picture"
import { useDating } from "./use-dating"
import { phoneReadWords, whenSaid } from "./words"

type Own = NonNullable<DatingDashboard["own"]>
type PhotoTest = NonNullable<Own["photoTest"]>

/**
 * The member's own Tinder profile, a row of Phone and profile (`?open=me`).
 * The profile as the phone last read it, a tab of Details; the AI's suggested photo order, bio
 * and prompt answers, each with before and after and its own Apply (Tyler, 18
 * Oct 2026: "nothing changes until you press Apply"), and Undo for the last
 * one; under an applied one, what the two weeks before and after it came to
 * (part 34 of "features/10"); and the first-photo test.
 */
export function MyProfileRecord() {
  const { data, busy, act, openPicture } = useDating()
  const { start, asked } = useRowActions()
  const { own } = data
  const review = own?.review ?? null
  const reading = data.reads.find((read) => read.kind === "read-own-profile")
  const onReadAgain = () => void act("read-own", readMyProfile)
  const onUndo = () => void act("undo", undoProfileApply)
  const onApply = (what: ProfileSuggestion) => void act(`apply:${changeKey(what)}`, () => applyProfileSuggestion(what))

  /** Apply, Applying, Applied with Undo, or nothing, on the right of one suggestion's heading. */
  const control = (what: ProfileSuggestion, already: boolean) => {
    if (!own) return null
    const key = changeKey(what)
    if (own.changing?.key === key) {
      return (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" />
          {own.changing.undo ? "Undoing on the phone" : "Applying on the phone"}
        </span>
      )
    }
    const applied = own.appliedAt[key]
    const undo =
      own.before && changeKey(own.before) === key ? (
        <Button type="button" variant="ghost" size="sm" disabled={busy === "undo"} onClick={onUndo}>
          {busy === "undo" ? <Loader2Icon className="animate-spin" /> : null}
          Undo
        </Button>
      ) : null
    if (already) {
      return (
        <span className="flex items-center gap-1 text-muted-foreground">
          {applied ? `Applied ${formatRecentDay(applied)}` : "Already like this"}
          {undo}
        </span>
      )
    }
    return (
      <span className="flex items-center gap-1">
        {undo}
        <Button type="button" variant="outline" size="sm" disabled={busy === `apply:${key}`} onClick={() => onApply(what)}>
          {busy === `apply:${key}` ? <Loader2Icon className="animate-spin" /> : null}
          Apply
        </Button>
      </span>
    )
  }

  const failedLine = (what: ProfileSuggestion) =>
    own?.failed?.key === changeKey(what) ? <p role="alert" className="text-destructive">The phone could not do this: {own.failed.error}</p> : null

  /** Under an applied change: did it help. A first-photo test changes the profile itself, so while one runs there is nothing to compare. */
  const effectLine = (what: ProfileSuggestion) => {
    const key = changeKey(what)
    if (!own?.appliedAt[key]) return null
    const effect = own.effects[key]
    if (!effect && !(own.photoTest && running(own.photoTest))) return null
    return <p className="text-muted-foreground tabular-nums">{effect ? effectWords(effect) : "A first-photo test is running, so nothing is counted for this change."}</p>
  }

  const readIt: RecordAction = { tick: "read", label: own ? "Read it again" : "Read my profile", short: "Read", icon: ScanSearchIcon, primary: !own, busy: busy === "read-own", act: onReadAgain }
  const reviewIt: RecordAction = { tick: "review", label: "Review again", short: "Review", icon: SparklesIcon, busy: busy === "review", act: () => void act("review", reviewMyProfile) }

  /** Starting or stopping the test, which moves photos on the real profile, so it asks first. */
  const startTest: RecordAction = {
    tick: "test",
    label: "Test my first photo",
    icon: BeakerIcon,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title="Test your first photo?"
        description={`It runs for three weeks. Each week the phone puts another of your top 3 photos first on your real Tinder profile, so your photos change places.${own?.before && changeKey(own.before) === changeKey({ kind: "photos" }) ? " Undo for the photo order you applied goes." : ""}`}
        confirmLabel="Start the test"
        destructive={false}
        describeError={datingErrorMessage}
        work={() => act("photo-test", startFirstPhotoTest)}
      />
    ),
  }
  const stopTest: RecordAction = {
    tick: "test",
    label: "Stop the test",
    icon: BeakerIcon,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title="Stop the first-photo test?"
        description="The weeks so far are kept, but the test cannot go on from here. The phone puts your photos back in the order they had before the test."
        confirmLabel="Stop the test"
        destructive
        describeError={datingErrorMessage}
        work={() => act("photo-test", stopFirstPhotoTest)}
      />
    ),
  }

  return (
    <>
      <RecordFrame
        avatar={<UserRoundIcon />}
        title="My Tinder profile"
        line={own ? `Read ${whenSaid(own.readAt)}` : "Not read yet"}
        hideLabel="Hide my Tinder profile"
        // 14px, as a lead's panel: the frame sets no size of its own, and the cards took the page's 16px.
        bodyClassName="text-sm"
        footer={<RecordFooter kind="dating-profile" defaults={["read", "review"]} label="More for your profile" actions={own ? [readIt, reviewIt] : [readIt]} />}
        body={
          <>
            <RecordDetails
              storageId="date-me-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PropertyFact icon={<ScanSearchIcon />} label="Read" value={own ? <PropertyDate value={own.readAt} time /> : "-"} tone={own ? "plain" : "empty"} tip="Reading it lets the AI suggest a photo order, a bio and new prompt answers. Nothing changes on Tinder until you click Apply on a suggestion." />
                      <PropertyFact icon={<ClockIcon />} label="Reviewed" value={own?.reviewMadeAt ? <PropertyDate value={own.reviewMadeAt} time /> : "-"} tone={own?.reviewMadeAt ? "plain" : "empty"} />
                      {reading ? <PropertyFact icon={<SmartphoneIcon />} label="Reading it" value={phoneReadWords(reading)} /> : null}
                    </PropertyRows>
                  ),
                },
                // The profile as the phone last read it, which was a block of its own until 1 Jan 2027.
                own && (own.photoIds.length || own.bio || (own.before && !review))
                  ? {
                      key: "profile",
                      name: "Profile",
                      lines: (
                        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
                          {own.photoIds.length ? <PhotoGrid title="Your Tinder photos" ids={own.photoIds} onOpen={openPicture} /> : null}
                          {own.bio ? <p className="leading-relaxed whitespace-pre-line">{own.bio}</p> : null}
                          {own.before && !review ? (
                            <p className="flex flex-wrap items-center gap-1 text-muted-foreground">
                              Your last applied change can still be undone.
                              <Button type="button" variant="ghost" size="sm" disabled={busy === "undo"} onClick={onUndo}>
                                {busy === "undo" ? <Loader2Icon className="animate-spin" /> : null}
                                Undo
                              </Button>
                            </p>
                          ) : null}
                        </div>
                      ),
                    }
                  : null,
              ]}
            />

            {own ? (
              <PanelCard icon={<SparklesIcon />} storageId="date-me-review" title="What the AI suggests">
                {own.aiError ? <ErrorRow message={own.aiError} onRetry={reviewIt.act} className="justify-items-start gap-2 px-0 py-0 text-left" /> : null}
                {review ? (
                  <>
                    <Suggestion title="Photo order" control={own.photoAfter ? control({ kind: "photos" }, own.photoAfter.join() === own.photoIds.join()) : null}>
                      {own.photoAfter ? (
                        <>
                          <BeforeAfter
                            before={<PhotoGrid title="Your photos, before" ids={own.photoIds} onOpen={openPicture} />}
                            after={<PhotoGrid title="Your photos, after" ids={own.photoAfter} onOpen={openPicture} />}
                          />
                          <ol className="grid gap-1 text-muted-foreground">
                            {review.photoOrder.map((item, place) => (
                              <li key={`${item.photo}-${place}`}>
                                {place + 1}. {item.why}
                              </li>
                            ))}
                          </ol>
                        </>
                      ) : (
                        <p className="text-muted-foreground">Your photos changed since the AI looked at them. Review again for a new order.</p>
                      )}
                      {failedLine({ kind: "photos" })}
                      {effectLine({ kind: "photos" })}
                    </Suggestion>

                    <Suggestion title="Bio" control={control({ kind: "bio" }, sameWords(own.bio, review.bio))}>
                      <BeforeAfter before={<Words text={own.bio} />} after={<Words text={review.bio} />} />
                      {failedLine({ kind: "bio" })}
                      {effectLine({ kind: "bio" })}
                    </Suggestion>

                    {review.prompts.map((prompt) => {
                      const now = own.prompts.find((item) => item.question === prompt.question)
                      const what: ProfileSuggestion = { kind: "prompt", question: prompt.question }
                      return (
                        <Suggestion
                          key={prompt.question}
                          title={prompt.question}
                          control={prompt.keep || !now ? null : control(what, sameWords(now.answer, prompt.answer))}
                        >
                          {!now ? (
                            <p className="text-muted-foreground">This prompt is no longer on your profile.</p>
                          ) : prompt.keep ? (
                            <>
                              <Words text={now.answer} />
                              <p className="text-muted-foreground">Keep this answer. Your About me does not say enough for a better one, or this one is better.</p>
                            </>
                          ) : (
                            <BeforeAfter before={<Words text={now.answer} />} after={<Words text={prompt.answer} />} />
                          )}
                          {failedLine(what)}
                          {effectLine(what)}
                        </Suggestion>
                      )
                    })}

                    {review.notes.length ? (
                      <ul className="grid list-disc gap-1 pl-4">
                        {review.notes.map((note) => (
                          <li key={note}>{note}</li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                ) : own.aiError ? null : (
                  <p className="text-muted-foreground">The AI reviews it on its next pass.</p>
                )}
              </PanelCard>
            ) : null}

            {own ? (
              <PanelCard icon={<BeakerIcon />} storageId="date-me-photo-test" title="First-photo test" meta={testMeta(own.photoTest)}>
                <PhotoTestBody test={own.photoTest} />
                <div className="flex flex-wrap gap-2">
                  {own.photoTest && running(own.photoTest) ? (
                    own.photoTest.phase === "restoring" ? null : (
                      <Button type="button" variant="outline" size="sm" onClick={() => start(stopTest)}>
                        Stop the test
                      </Button>
                    )
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => start(startTest)}>
                      <BeakerIcon />
                      Test my first photo
                    </Button>
                  )}
                </div>
              </PanelCard>
            ) : null}
          </>
        }
      />
      {asked}
    </>
  )
}

/** One suggestion: its heading with Apply on the right, then what it would change. */
function Suggestion({ title, control, children }: { title: string; control: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-2 border-t pt-3 first:border-t-0 first:pt-0">
      <div className="flex min-h-7 items-center gap-2">
        <h3 className="min-w-0 flex-1 font-medium">{title}</h3>
        {control}
      </div>
      {children}
    </section>
  )
}

function BeforeAfter({ before, after }: { before: React.ReactNode; after: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <p className="text-muted-foreground">Before</p>
        {before}
      </div>
      <div className="grid gap-1">
        <p className="text-muted-foreground">After</p>
        {after}
      </div>
    </div>
  )
}

function Words({ text }: { text: string }) {
  return text.trim() ? <p className="leading-relaxed whitespace-pre-line">{text}</p> : <p className="text-muted-foreground">Empty</p>
}

function running(test: PhotoTest): boolean {
  return test.phase !== "done" && test.phase !== "restored"
}

function testMeta(test: PhotoTest | null): string | undefined {
  if (!test) return undefined
  if (test.phase === "done") return "done"
  if (test.phase === "restored") return test.stopped ? "stopped" : "no winner"
  if (test.phase === "restoring") return "stopping"
  const week = test.weeks.find((item) => item.current) ?? test.weeks.find((item) => !item.endedAt)
  return week ? `week ${week.place} of ${test.weeks.length}` : undefined
}

/** "14 matches per 100 likes (3 matches from 21 likes)", or what a week with no likes says. */
function weekNumbers(week: PhotoTest["weeks"][number]): string {
  const counts = `${week.matches} ${plural(week.matches, "match", "matches")} from ${week.likes} ${plural(week.likes, "like")}`
  return week.per100 === null ? `No likes, so no number (${counts})` : `${week.per100} matches per 100 likes (${counts})`
}

function PhotoTestBody({ test }: { test: PhotoTest | null }) {
  if (!test) {
    return (
      <p className="text-muted-foreground">
        Puts each of your top 3 photos first for a week, three weeks in all. Then it shows matches per 100 likes for each and puts the winner first.
      </p>
    )
  }
  const winner = test.weeks.find((week) => week.winner)
  const moving = test.weeks.find((week) => !week.startedAt && !test.stopped)
  let summary = ""
  if (test.phase === "moving" && moving) summary = `The phone is putting photo ${moving.place} first. Its week starts once Tinder shows it first.`
  else if (test.phase === "week" && test.weekEndsAt) summary = `Counting until ${whenSaid(test.weekEndsAt)}.`
  else if (test.phase === "putting-winner-first" && winner) summary = `Photo ${winner.place} won. The phone is putting it first.`
  else if (test.phase === "done" && winner) summary = `Photo ${winner.place} won with ${winner.per100} matches per 100 likes, and it is first now.`
  else if (test.phase === "restoring") summary = test.stopped ? "Stopped. The phone is putting your old order back." : "No week had any likes, so there is no winner. The phone is putting your old order back."
  else if (test.phase === "restored" && test.moveError) summary = "The test ended because the phone could not move your photos. They were left as they are."
  else if (test.phase === "restored") summary = test.stopped ? "Stopped. Your order from before the test is back." : "No week had any likes, so there was no winner. Your order from before the test is back."

  return (
    <>
      {summary ? <p>{summary}</p> : null}
      {test.moveError ? (
        <p role="alert" className="text-destructive">
          {test.phase === "restored" ? test.moveError : `The phone could not move the photo: ${test.moveError} Date tries again within the hour.`}
        </p>
      ) : null}
      <ol className="grid gap-2">
        {test.weeks.map((week) => (
          <li key={week.place} className="flex items-start gap-3">
            <DatingPicture pictureId={week.photoId} alt={`Photo ${week.place}`} className="h-14 w-10 shrink-0 rounded" />
            <span className="grid gap-0.5">
              <span className="font-medium">
                Photo {week.place}
                {week.winner ? ", the winner" : ""}
              </span>
              <span className="text-muted-foreground">
                {week.endedAt
                  ? weekNumbers(week)
                  : week.current
                    ? `Week ${week.place}, so far: ${weekNumbers(week)}`
                    : week.startedAt
                      ? "Stopped before its week ended"
                      : test.stopped
                        ? "Not tested"
                        : `Week ${week.place}, not started yet`}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}

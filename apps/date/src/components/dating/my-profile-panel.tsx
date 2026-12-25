import * as React from "react"
import { FlaskConicalIcon, Loader2Icon, ScanSearchIcon, SparklesIcon, UserRoundIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { effectWords } from "@/lib/dating/insights"
import { changeKey, sameWords, type ProfileSuggestion } from "@/lib/dating/own-profile"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import type { OpenPicture } from "./picture-dialog"
import { dayWords, phoneReadWords, whenWords } from "./words"

type Own = NonNullable<DatingDashboard["own"]>
type PhotoTest = NonNullable<Own["photoTest"]>

/**
 * The member's own Tinder profile, in the Dating dashboard's right panel
 * (`?open=me`), opened from the My Tinder profile block on the left page. The profile as the
 * phone last read it; the AI's suggested photo order, bio and prompt
 * answers, each with before and after and its own Apply (Tyler, 18 Oct 2026:
 * "nothing changes until you press Apply"), and Undo for the last one; under
 * an applied one, what the two weeks before and after it came to (part 34 of
 * "features/10"); and the first-photo test.
 */
export function MyProfilePanel({
  own,
  reading,
  busy,
  onReadAgain,
  onReviewAgain,
  onApply,
  onUndo,
  onStartTest,
  onStopTest,
  onOpenPicture,
}: {
  own: DatingDashboard["own"]
  /** The read of the profile the phone has not done yet. */
  reading: DatingDashboard["reads"][number] | undefined
  busy: string | null
  onReadAgain: () => void
  onReviewAgain: () => void
  onApply: (what: ProfileSuggestion) => void
  onUndo: () => void
  onStartTest: () => Promise<boolean>
  onStopTest: () => Promise<boolean>
  onOpenPicture: (picture: OpenPicture) => void
}) {
  const [starting, setStarting] = React.useState(false)
  const [stopping, setStopping] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const review = own?.review ?? null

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
          {applied ? `Applied ${dayWords(applied)}` : "Already like this"}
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
    own?.failed?.key === changeKey(what) ? <p className="text-destructive">The phone could not do this: {own.failed.error}</p> : null

  /** Under an applied change: did it help. A first-photo test changes the profile itself, so while one runs there is nothing to compare. */
  const effectLine = (what: ProfileSuggestion) => {
    const key = changeKey(what)
    if (!own?.appliedAt[key]) return null
    const effect = own.effects[key]
    if (!effect && !(own.photoTest && running(own.photoTest))) return null
    return <p className="text-muted-foreground tabular-nums">{effect ? effectWords(effect) : "A first-photo test is running, so nothing is counted for this change."}</p>
  }

  const fromMenu = (work: () => void) => {
    setMenuOpen(false)
    work()
  }
  return (
    <>
      <RecordFrame
        avatar={<UserRoundIcon />}
        title="My Tinder profile"
        line={`${own ? `Read ${whenWords(own.readAt)}` : "Not read yet"}${reading ? `. ${phoneReadWords(reading)}` : ""}`}
        hideLabel="Hide my Tinder profile"
        // 14px, as a lead's panel: the frame sets no size of its own, and the cards took the page's 16px.
        bodyClassName="text-sm"
        actions={
          // Read it again and Review again, in the design's tabbed ⋮ (task "features/07-three-panel-design").
          <TabbedMenu
            label="My Tinder profile menu"
            align="end"
            width="20.4rem"
            hideLoneTab
            open={menuOpen}
            onOpenChange={setMenuOpen}
            tabs={[
              {
                value: "general",
                label: "General",
                content: (
                  <div className="grid p-1.5">
                    <MenuFooterButton
                      icon={busy === "read-own" ? <Loader2Icon className="animate-spin" /> : <ScanSearchIcon />}
                      disabled={busy === "read-own"}
                      onClick={() => fromMenu(onReadAgain)}
                    >
                      {own ? "Read it again" : "Read my profile"}
                    </MenuFooterButton>
                    {own ? (
                      <MenuFooterButton
                        icon={busy === "review" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                        disabled={busy === "review"}
                        onClick={() => fromMenu(onReviewAgain)}
                      >
                        Review again
                      </MenuFooterButton>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        }
        body={
          <>
          <PanelCard storageId="date-me-profile" title="Your Tinder profile">
            <p className="text-muted-foreground">
              {own
                ? "As the phone last read it. Nothing changes on Tinder until you click Apply on a suggestion."
                : "Reading it lets the AI suggest a photo order, a bio and new prompt answers. Nothing on the profile is changed."}
            </p>
            {own?.photoIds.length ? <PhotoRow title="Your Tinder photos" ids={own.photoIds} size="large" onOpen={onOpenPicture} /> : null}
            {own?.bio ? <p className="leading-relaxed whitespace-pre-line">{own.bio}</p> : null}
            {own?.before && !review ? (
              <p className="flex flex-wrap items-center gap-1 text-muted-foreground">
                Your last applied change can still be undone.
                <Button type="button" variant="ghost" size="sm" disabled={busy === "undo"} onClick={onUndo}>
                  {busy === "undo" ? <Loader2Icon className="animate-spin" /> : null}
                  Undo
                </Button>
              </p>
            ) : null}
            {own ? null : (
              <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={busy === "read-own"} onClick={onReadAgain}>
                {busy === "read-own" ? <Loader2Icon className="animate-spin" /> : null}
                Read my profile
              </Button>
            )}
          </PanelCard>

          {own ? (
            <PanelCard storageId="date-me-review" title="What the AI suggests" meta={review ? `reviewed ${whenWords(own.reviewMadeAt)}` : undefined}>
              {own.aiError ? <p className="text-destructive">{own.aiError}</p> : null}
              {review ? (
                <>
                  <Suggestion title="Photo order" control={own.photoAfter ? control({ kind: "photos" }, own.photoAfter.join() === own.photoIds.join()) : null}>
                    {own.photoAfter ? (
                      <>
                        <BeforeAfter
                          before={<PhotoRow title="Your photos, before" ids={own.photoIds} onOpen={onOpenPicture} />}
                          after={<PhotoRow title="Your photos, after" ids={own.photoAfter} onOpen={onOpenPicture} />}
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
            <PanelCard storageId="date-me-photo-test" title="First-photo test" meta={testMeta(own.photoTest)}>
              <PhotoTestBody test={own.photoTest} />
              <div className="flex flex-wrap gap-2">
                {own.photoTest && running(own.photoTest) ? (
                  own.photoTest.phase === "restoring" ? null : (
                    <Button type="button" variant="outline" size="sm" onClick={() => setStopping(true)}>
                      Stop the test
                    </Button>
                  )
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => setStarting(true)}>
                    <FlaskConicalIcon />
                    Test my first photo
                  </Button>
                )}
              </div>
            </PanelCard>
          ) : null}
          </>
        }
      />
      <ConfirmDialog
        open={starting}
        onOpenChange={setStarting}
        title="Test your first photo?"
        description={`It runs for three weeks. Each week the phone puts another of your top 3 photos first on your real Tinder profile, so your photos change places.${own?.before && changeKey(own.before) === changeKey({ kind: "photos" }) ? " Undo for the photo order you applied goes." : ""}`}
        confirmLabel="Start the test"
        destructive={false}
        loading={busy === "photo-test"}
        onConfirm={() => void onStartTest().then((ok) => ok && setStarting(false))}
      />
      <ConfirmDialog
        open={stopping}
        onOpenChange={setStopping}
        title="Stop the first-photo test?"
        description="The weeks so far are kept, but the test cannot go on from here. The phone puts your photos back in the order they had before the test."
        confirmLabel="Stop the test"
        loading={busy === "photo-test"}
        onConfirm={() =>
          void onStopTest().then((done) => {
            if (done) setStopping(false)
          })
        }
      />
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

/** Photos in one order. A click opens one full size, with next and previous through this row's own order. */
function PhotoRow({ title, ids, size = "small", onOpen }: { title: string; ids: string[]; size?: "small" | "large"; onOpen: (picture: OpenPicture) => void }) {
  const rounded = size === "large" ? "rounded-md" : "rounded"
  return (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((id, index) => (
        <button
          key={id}
          type="button"
          className={cn("block overflow-hidden", rounded, focusRing)}
          aria-label={`Open photo ${index + 1} of ${ids.length} full size`}
          onClick={() => onOpen({ id, title, set: ids })}
        >
          <DatingPicture pictureId={id} alt="" className={cn(rounded, size === "large" ? "h-24 w-16" : "h-14 w-10")} />
        </button>
      ))}
    </div>
  )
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
  const counts = `${plural(week.matches, "match", "matches")} from ${plural(week.likes, "like", "likes")}`
  return week.per100 === null ? `No likes, so no number (${counts})` : `${week.per100} matches per 100 likes (${counts})`
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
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
  else if (test.phase === "week" && test.weekEndsAt) summary = `Counting until ${whenWords(test.weekEndsAt)}.`
  else if (test.phase === "putting-winner-first" && winner) summary = `Photo ${winner.place} won. The phone is putting it first.`
  else if (test.phase === "done" && winner) summary = `Photo ${winner.place} won with ${winner.per100} matches per 100 likes, and it is first now.`
  else if (test.phase === "restoring") summary = test.stopped ? "Stopped. The phone is putting your old order back." : "No week had any likes, so there is no winner. The phone is putting your old order back."
  else if (test.phase === "restored" && test.moveError) summary = "The test ended because the phone could not move your photos. They were left as they are."
  else if (test.phase === "restored") summary = test.stopped ? "Stopped. Your order from before the test is back." : "No week had any likes, so there was no winner. Your order from before the test is back."

  return (
    <>
      {summary ? <p>{summary}</p> : null}
      {test.moveError ? (
        <p className="text-destructive">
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

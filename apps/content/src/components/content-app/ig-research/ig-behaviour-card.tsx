import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Trash2Icon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  addIgReaderFn,
  getIgResearchErrorMessage,
  loadIgReaders,
  removeIgReaderFn,
  saveIgPostsPerDayFn,
  saveIgTrackerPostsPerDayFn,
  saveSignedOutPostsPerDayFn,
  type IgReaderView,
  type SignedOutSettings,
} from "@/lib/api/content-app/ig-research"
import { IG_POSTS_PER_DAY } from "@/lib/viral/instagram"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import { SignedOutFields } from "./signed-out-fields"
import { useSavedNumber } from "./use-saved-number"

type IgBehaviour = { readers: IgReaderView[]; postsPerDay: number; trackerPostsPerDay: number; signedOut: SignedOutSettings }

/** Instagram's part as last read or edited, held while the page is open so the tab draws at once when opened again. Browser only. */
const memory: { held: IgBehaviour | null } = { held: null }

/**
 * Settings → Behaviour, under Instagram: IG Research's reading accounts and
 * the posts each may see a day (`workspace/docs/ig-research.md`; Tyler, 30
 * Nov 2026: "Spare account in a browser", "200 a day"), and IG Account
 * Tracker's share of them (`workspace/docs/ig-account-tracker.md`; Tyler, 1
 * Dec 2026: "Tracker gets its own number"). Above them, that tracker's reads
 * with no account at all (`signed-out-fields.tsx`).
 *
 * Instagram shows its search and hashtags to nobody signed out, so it is read
 * by a browser profile signed in to a throwaway Instagram account that only
 * ever reads. It is the one Instagram account on a browser: the accounts that
 * post stay on phones. Saves itself like the rest of the tab.
 */
export function IgBehaviourCard({
  profiles,
}: {
  /** Profiles that hold no account and are not the reader, the ones a reading account can be. */
  profiles: Array<{ id: string; name: string }>
}) {
  const [view, setView] = React.useState<IgBehaviour | null>(() => (typeof window === "undefined" ? null : memory.held))
  const [error, setError] = React.useState<string | null>(null)
  // Counted up by Try again, which reads them again.
  const [reads, setReads] = React.useState(0)
  function tryAgain() {
    dismissErrorToast()
    setError(null)
    setReads((count) => count + 1)
  }
  const [busy, setBusy] = React.useState(false)
  const [removing, setRemoving] = React.useState<IgReaderView | null>(null)
  const setSaveStatus = useReportedSaveStatus()

  /** A change to what is shown, in the copy held for the next visit too, so a number refused after leaving is not shown again. */
  const show = React.useCallback((change: (current: IgBehaviour) => IgBehaviour) => {
    if (memory.held) memory.held = change(memory.held)
    setView((current) => current && change(current))
  }, [])

  const posts = useSavedNumber({
    save: saveIgPostsPerDayFn,
    show: (postsPerDay) => show((current) => ({ ...current, postsPerDay })),
    setSaveStatus,
  })
  const trackerPosts = useSavedNumber({
    save: saveIgTrackerPostsPerDayFn,
    show: (trackerPostsPerDay) => show((current) => ({ ...current, trackerPostsPerDay })),
    // Each reading account's lines say the new split.
    onSaved: () => read(),
    setSaveStatus,
  })
  const signedOutPosts = useSavedNumber({
    save: saveSignedOutPostsPerDayFn,
    show: (postsPerDay) => show((current) => ({ ...current, signedOut: { ...current.signedOut, postsPerDay } })),
    // What today's reads now say.
    onSaved: () => read(),
    setSaveStatus,
  })
  const { landed: postsLanded } = posts
  const { landed: trackerPostsLanded } = trackerPosts
  const { landed: signedOutPostsLanded } = signedOutPosts

  const hold = React.useCallback(
    (next: IgBehaviour) => {
      memory.held = next
      postsLanded(next.postsPerDay)
      trackerPostsLanded(next.trackerPostsPerDay)
      signedOutPostsLanded(next.signedOut.postsPerDay)
    },
    [postsLanded, trackerPostsLanded, signedOutPostsLanded]
  )

  async function read() {
    const next = await loadIgReaders()
    hold(next)
    setView(next)
  }

  React.useEffect(() => {
    let live = true
    loadIgReaders().then(
      (next) => {
        hold(next)
        if (live) setView(next)
      },
      (failure: unknown) => {
        if (live && !memory.held) setError(getIgResearchErrorMessage(failure))
      }
    )
    return () => {
      live = false
    }
  }, [reads, hold])

  async function readerChange(change: () => Promise<void>) {
    setBusy(true)
    setSaveStatus("saving")
    try {
      await change()
      await read()
      setSaveStatus("saved")
      return true
    } catch (failure) {
      setSaveStatus("idle")
      showErrorToast(getIgResearchErrorMessage(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  const readers = view?.readers ?? []
  const free = profiles.filter((profile) => !readers.some((reader) => reader.profileId === profile.id))

  return (
    <CollapsibleSettingsCard
      storageId="content-behaviour-instagram"
      title="Instagram"
      description="How IG Account Tracker reads accounts with nobody signed in, and the reading accounts IG Keyword Tracker reads Instagram with."
      contentClassName="grid gap-4"
    >
      {error ? (
        <ErrorRow message={`Instagram's settings could not be read. ${error}`} onRetry={tryAgain} className="justify-items-start px-0 py-0 text-left" />
      ) : !view ? (
        <LoadingRow label="Reading Instagram's settings" />
      ) : (
        <>
          <SignedOutFields
            value={view.signedOut}
            onChange={(signedOut) => show((current) => ({ ...current, signedOut }))}
            onPostsChange={signedOutPosts.change}
            onPostsCommit={() => void signedOutPosts.commit(view.signedOut.postsPerDay)}
            onSaved={read}
            setSaveStatus={setSaveStatus}
          />
          <div className="grid gap-2">
            <p className="text-sm font-medium">Reading accounts</p>
            {readers.length ? (
              <ul className="grid gap-2">
                {readers.map((reader) => (
                  <li key={reader.id} className="flex min-w-0 items-center gap-3 rounded-lg border p-3">
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-sm">
                        {reader.profileName}
                        <span className="text-muted-foreground"> · {reader.handle ? `signed in as @${reader.handle}` : "not seen signed in yet"}</span>
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {reader.postsToday} of {reader.postsPerDay} posts today, {reader.trackerToday} of {reader.trackerPerDay} of them for IG Account Tracker
                      </span>
                      {reader.stoppedReason ? <span className="text-xs text-amber-700 dark:text-amber-400">{reader.stoppedReason}</span> : null}
                      {reader.trackerStoppedReason && reader.trackerStoppedReason !== reader.stoppedReason ? (
                        <span className="text-xs text-amber-700 dark:text-amber-400">{reader.trackerStoppedReason}</span>
                      ) : null}
                    </span>
                    <Hint label={`Stop ${reader.profileName} reading Instagram`}>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Stop ${reader.profileName} reading Instagram`} onClick={() => setRemoving(reader)}>
                        <Trash2Icon className="size-4" />
                      </Button>
                    </Hint>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-destructive">There is no Instagram reading account, so IG Keyword Tracker reads nothing and every search is refused.</p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="content-instagram-add-reader">Add a reading account</Label>
            <Select value="" disabled={busy} onValueChange={(profileId) => void readerChange(() => addIgReaderFn(profileId))}>
              <SelectTrigger id="content-instagram-add-reader" className="w-full sm:w-fit sm:min-w-64">
                <SelectValue placeholder={free.length ? "Pick a browser profile" : "No free browser profile"} />
              </SelectTrigger>
              <SelectContent>
                {free.length ? (
                  free.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name}
                    </SelectItem>
                  ))
                ) : (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">Every free profile reads Instagram already, or is the reader.</p>
                )}
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            Instagram shows its search and hashtags to nobody signed out, so IG Keyword Tracker reads it with a browser profile signed in to a throwaway Instagram
            account that only ever reads. It is never offered as an account that posts, and one that searches X or LinkedIn is refused. Make a new one, with
            a proxy of its own, on the{" "}
            <Link to="/admin/anti-detect" search={{ section: "profiles" }} className={textLinkClassName}>
              Anti Detect dashboard&apos;s Profiles
            </Link>
            , and sign it in to Instagram there. With two or more, each read goes to the one that has seen the fewest posts today. One Instagram has stopped is
            skipped until tomorrow.
          </p>
          <NumberField
            id="content-instagram-posts-per-day"
            label="Posts each reading account may see a day"
            hint="Most posts each reading account is shown in a day, counting every post a search, a hashtag, a creator or a post's comments put in front of it. At the number it reads nothing more until midnight UTC. The daily re-check always leaves 60 for searches you click."
            value={view.postsPerDay}
            min={IG_POSTS_PER_DAY.min}
            max={IG_POSTS_PER_DAY.max}
            inputClassName="w-full sm:w-32"
            onChange={posts.change}
            onCommit={() => void posts.commit(view.postsPerDay)}
          />
          <NumberField
            id="content-instagram-tracker-posts-per-day"
            label="Of those, IG Account Tracker's posts a day"
            hint="The share of each reading account's day IG Account Tracker reads with: first reads, daily checks, weekly runs and the older posts of each account. It comes out of the posts above, never on top of them, so IG Keyword Tracker reads from what is left."
            value={Math.min(view.trackerPostsPerDay, view.postsPerDay)}
            min={0}
            max={view.postsPerDay}
            inputClassName="w-full sm:w-32"
            onChange={trackerPosts.change}
            onCommit={() => void trackerPosts.commit(Math.min(view.trackerPostsPerDay, view.postsPerDay))}
          />
        </>
      )}
      <QuestionDropdown
        open={removing !== null}
        onOpenChange={(open) => (open ? null : setRemoving(null))}
        title={`Stop ${removing?.profileName ?? "this profile"} reading Instagram?`}
        description="Its waiting reads go to another reading account. The profile and its sign-in stay as they are."
        confirmLabel="Stop reading"
        loading={busy}
        onConfirm={() =>
          removing
            ? void readerChange(() => removeIgReaderFn(removing.id)).then((done) => {
                if (done) setRemoving(null)
              })
            : undefined
        }
      />
    </CollapsibleSettingsCard>
  )
}

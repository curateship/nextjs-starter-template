import * as React from "react"
import { CopyPlusIcon, ListChecksIcon, Loader2Icon } from "lucide-react"

import { FoldingMenu, MenuAction, MenuSection } from "@/components/shared/folding-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { InlineError } from "@/components/ui/inline-error"
import { Switch } from "@/components/ui/switch"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { getAllNewVideos, getTrackerErrorMessage, loadNewVideosState, saveDailyNewVideos } from "@/lib/api/content-app/channel-tracker"
import { getAllNewPosts, getIgTrackerErrorMessage, loadNewPostsState, saveDailyNewPosts } from "@/lib/api/content-app/ig-tracker"
import { DAILY_READ_START, clockWords, minuteOfTimeBox, someNames, timeBoxValue, type DailyTime, type ProjectReadsState } from "@/lib/content-app/channel-tracker/new-videos"
import { followedWords, isAccountTool, networkOfTool, type FollowedWords, type ToolKey } from "@/lib/content-app/channel-tracker/tools-search"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

/** How often the page asks again while the project's channels are being read. */
const READING_CHECK_MS = 3_000
const SAVE_DELAY_MS = 700

/** Each tracker's own doors: a project's channels, or its accounts on one network. */
function doorsOf(tool: ToolKey) {
  if (!isAccountTool(tool)) return { load: loadNewVideosState, getAll: getAllNewVideos, saveDaily: saveDailyNewVideos, errorMessage: getTrackerErrorMessage }
  const network = networkOfTool(tool)
  return {
    load: (projectId: string | null) => loadNewPostsState(network, projectId),
    getAll: (projectId: string | null) => getAllNewPosts(network, projectId),
    saveDaily: (projectId: string | null, daily: DailyTime | null) => saveDailyNewPosts(network, projectId, daily),
    errorMessage: getIgTrackerErrorMessage,
  }
}

/**
 * How reading all of a project's channels or accounts stands, for its page:
 * the read itself is the worker's, so the page asks again every 3 seconds
 * until none is left. `onRead` runs each time one starts or finishes, for the
 * lists to read again.
 */
export function useProjectReads(tool: ToolKey, projectId: string | null, onRead: () => void) {
  const doors = React.useMemo(() => doorsOf(tool), [tool])
  const state = useLoad(() => doors.load(projectId), doors.errorMessage, { keys: [tool, projectId] })
  const [run, busy] = useAsyncAction(doors.errorMessage)
  const { setData } = state
  const reading = state.data?.reading ?? null

  const latest = React.useRef(onRead)
  React.useEffect(() => {
    latest.current = onRead
  })
  const before = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (before.current !== null && before.current !== reading) latest.current()
    before.current = reading
  }, [reading])

  React.useEffect(() => {
    if (!reading) return
    let gone = false
    const timer = window.setInterval(() => {
      void doors
        .load(projectId)
        .then((next) => (gone ? undefined : setData(next)))
        .catch(() => {})
    }, READING_CHECK_MS)
    return () => {
      gone = true
      window.clearInterval(timer)
    }
  }, [doors, projectId, reading, setData])

  return {
    words: followedWords(tool),
    state: state.data,
    error: state.error,
    busy,
    getAll: () => void run(async () => setData(await doors.getAll(projectId))),
    saveDaily: (daily: DailyTime | null) => void run(async () => setData(await doors.saveDaily(projectId, daily))),
  }
}

export type ProjectReads = ReturnType<typeof useProjectReads>

/**
 * The ⋮ of a project's page, on both tabs: the time each day its channels or
 * accounts are read (Tyler, 24 Dec 2026: "automatically get newest videos for
 * all channels at a certain time each day"), then Get new videos, or Get new
 * posts, and Select on the first tab.
 * Both were buttons in the header first (Tyler, 24 Dec 2026: "get new video
 * button should be in the 3 dotted dropdown"). No tabs, since it would have one: "we dont need tabs in the
 * 3 dotted dropdown".
 */
export function ProjectReadsMenu({ reads, massSelect = null }: { reads: ProjectReads; massSelect?: { on: boolean; onToggle: () => void } | null }) {
  const [open, setOpen] = React.useState(false)
  const [dailyOpen, setDailyOpen] = React.useState(false)
  const reading = reads.state?.reading ?? 0
  const daily = reads.state?.daily ?? null
  const { one, many, posts } = reads.words
  return (
    <FoldingMenu label="More for this project" open={open} onOpenChange={setOpen}>
      <MenuSection label={`New ${posts} every day`} value={daily ? clockWords(daily.minuteOfDay) : "Off"} open={dailyOpen} onToggle={() => setDailyOpen((was) => !was)}>
        {reads.state ? <DailyRead words={reads.words} daily={daily} onSave={reads.saveDaily} /> : reads.error ? <InlineError>{reads.error}</InlineError> : <p className="text-sm text-muted-foreground">Loading…</p>}
      </MenuSection>
      {/* The shell's line sits 4px from the rows and the menu's edge 8px (Tyler, 24 Dec 2026: "fix spacing"), so this one is 8px too. */}
      <div className="-mx-2 my-2 border-t" />
      {/* The menu stays open, so the count is there to watch. */}
      <MenuAction
        icon={reading ? <Loader2Icon className="size-4 animate-spin" /> : <CopyPlusIcon className="size-4" />}
        disabled={reading > 0 || reads.busy}
        onClick={reads.getAll}
      >
        {reading ? `Reading ${reading.toLocaleString("en-US")} ${reading === 1 ? one : many}…` : `Get new ${posts}`}
      </MenuAction>
      {massSelect ? (
        <MenuAction
          icon={<ListChecksIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            massSelect.onToggle()
          }}
        >
          {massSelect.on ? "Hide select" : "Select"}
        </MenuAction>
      ) : null}
    </FoldingMenu>
  )
}

/** The switch and the time, saved as they change. */
function DailyRead({ words, daily, onSave }: { words: FollowedWords; daily: ProjectReadsState["daily"]; onSave: (daily: DailyTime | null) => void }) {
  const [time, setTime] = React.useState(timeBoxValue(daily?.minuteOfDay ?? DAILY_READ_START))
  const { later, cancel } = useSaveAfterTyping(SAVE_DELAY_MS)
  // The clock it runs on is the one of whoever set it, and saving again moves it to this browser's.
  const at = (minuteOfDay: number) => ({ minuteOfDay, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="daily-new-videos">Get new {words.posts} every day</Label>
        <Switch
          id="daily-new-videos"
          checked={daily !== null}
          onCheckedChange={(on) => {
            // A time still waiting to be saved would switch it back on.
            cancel()
            onSave(on ? at(minuteOfTimeBox(time) ?? DAILY_READ_START) : null)
          }}
        />
      </div>
      {daily ? (
        <div className="grid gap-2">
          <Label htmlFor="daily-new-videos-time">Time</Label>
          <Input
            id="daily-new-videos-time"
            type="time"
            value={time}
            onChange={(event) => {
              const next = event.target.value
              setTime(next)
              const minute = minuteOfTimeBox(next)
              // An emptied or half-typed time saves nothing, and the one on record holds.
              if (minute === null) cancel()
              else later(() => onSave(at(minute)))
            }}
          />
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {daily ? `Next: ${formatDateTime(daily.nextRunAt)}, for every ${words.one} in this project.` : `Reads every ${words.one} in this project for new ${words.posts}, at a time you pick.`}
      </p>
    </div>
  )
}

/** The lines under the header: how many wait for tomorrow, and once none is being read, which could not be. */
export function ReadsNote({ reads }: { reads: ProjectReads }) {
  const { reading, failed, notes = [] } = reads.state ?? { reading: 0, failed: [] }
  const lines = [...notes, ...(!reading && failed.length ? [`Could not read ${someNames(failed)}. Open the ${reads.words.one} to see why.`] : [])]
  if (!lines.length) return null
  return (
    <div className="grid gap-1 border-b px-6 py-2 text-xs text-muted-foreground">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}

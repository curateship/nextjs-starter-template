import * as React from "react"
import { CalendarClockIcon, CopyPlusIcon, Loader2Icon } from "lucide-react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Hint } from "@/components/social/hint"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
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
 * What a project's ⋮ has on both tabs: Get new videos, or Get new posts
 * (Tyler, 24 Dec 2026: "get new video button should be in the 3 dotted
 * dropdown"), and the time each day its channels or accounts are read
 * ("automatically get newest videos for all channels at a certain time each
 * day"), whose switch and time open in a dropdown of their own.
 */
export function useReadsMenu(reads: ProjectReads) {
  const [timing, setTiming] = React.useState(false)
  const reading = reads.state?.reading ?? 0
  const daily = reads.state?.daily ?? null
  const { one, many, posts } = reads.words
  const readingWords = `Reading ${reading.toLocaleString("en-US")} ${reading === 1 ? one : many}…`
  return {
    /** Beside the header's New button while any is being read: the ⋮ shuts on the click that starts it. */
    working: reading ? (
      <Hint label={readingWords}>
        <span role="status" aria-label={readingWords} className="grid size-9 shrink-0 place-items-center">
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
        </span>
      </Hint>
    ) : null,
    items: [
      {
        label: reading ? readingWords : `Get new ${posts}`,
        icon: reading ? <Loader2Icon className="size-4 animate-spin" /> : <CopyPlusIcon className="size-4" />,
        onClick: () => {
          if (!reading && !reads.busy) reads.getAll()
        },
      },
      {
        label: `New ${posts} every day: ${daily ? clockWords(daily.minuteOfDay) : "Off"}`,
        icon: <CalendarClockIcon className="size-4" />,
        onClick: () => setTiming(true),
      },
    ],
    window: (
      <FormDropdown open={timing} title={`New ${posts} every day`} onClose={() => setTiming(false)}>
        {reads.state ? <DailyRead words={reads.words} daily={daily} onSave={reads.saveDaily} /> : reads.error ? <InlineError>{reads.error}</InlineError> : <LoadingRow label="Reading the time" />}
      </FormDropdown>
    ),
  }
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

/** The line under the header: how many wait for tomorrow, and once none is being read, which could not be. */
export function readsNotice({ state, words }: ProjectReads): React.ReactNode {
  const { reading, failed, notes = [] } = state ?? { reading: 0, failed: [] }
  const lines = [...notes, ...(!reading && failed.length ? [`Could not read ${someNames(failed)}. Open the ${words.one} to see why.`] : [])]
  return lines.length ? (
    <div className="grid gap-1">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  ) : null
}

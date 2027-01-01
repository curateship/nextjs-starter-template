import * as React from "react"
import {
  CheckCheckIcon,
  ListChecksIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
  SubtitlesIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { Hint } from "@/components/video-assets/hint"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { ToolCard } from "@/components/video-editor/tool-panel-frame"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { SubtitleDownloadMenu, useSubtitleUpload } from "@/components/video-editor/subtitle-file-actions"
import { useSubtitleExportFit } from "@/components/video-editor/use-subtitle-export-fit"
import { useOpeningCheck, useSubtitleProblems } from "@/components/video-editor/use-subtitle-check"
import { useSubtitlesUi } from "@/components/video-editor/subtitles-ui"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { moveHint } from "@/lib/video/opening-check"
import {
  addSubtitle,
  changeSubtitle,
  lineStraightAfter,
  readSubtitleTime,
  removeSubtitles,
  subtitleAt,
  subtitleTime,
  type Subtitle,
} from "@/lib/video/subtitles"
import { editorId } from "@/lib/video/timeline-utils"

/**
 * The heading's icons at the panel's narrowest, where the tool's box is about 11rem: a size smaller and no
 * gap, so the arrow back and all four fit inside it. At 32px with their gaps the last one ran 36px past the
 * panel's edge.
 */
const NARROW_ICON = "@max-[14rem]/tool:size-7"

/** After the list is scrolled by hand, how long it is left where it was before following the playhead again. */
const HAND_SCROLL_PAUSE_MS = 4000

/**
 * The Subtitles panel (`workspace/docs/subtitles.md`, Parts 2, 3 and 10): every
 * line of the video's subtitles in time order, its start, end and words
 * edited in place. A click on a row moves the playhead there, the row playing
 * is marked, and the check marks rows a viewer cannot read. Add line types a
 * new one at the playhead; Enter in a row's words types the next.
 */
export function SubtitlesPanel({ back }: { back: { label: string; onClick: () => void } }) {
  const { dispatch, store, clock, videoId, saveNow } = useEditorRuntime()
  const lines = useEditorSelector((state) => state.subtitles)
  const ui = useSubtitlesUi()
  const problems = useSubtitleProblems()
  const opening = useOpeningCheck()
  const { sticker } = opening
  const fit = useSubtitleExportFit(videoId)
  const [onlyProblems, setOnlyProblems] = React.useState(false)
  // Select puts a tick box on every line; Done takes them away and lets go of the ticks.
  const [selecting, setSelecting] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  const words = React.useRef(new Map<string, HTMLTextAreaElement>())

  const playingId = React.useSyncExternalStore(
    clock.subscribe,
    () => subtitleAt(store.getSnapshot().state.subtitles, clock.getTime())?.id ?? null,
    () => null
  )

  // A line asked for (a new one, or a double click on its block) takes the
  // cursor once its row is drawn.
  const focusRequest = ui?.focusRequest ?? null
  React.useEffect(() => {
    if (!focusRequest) return
    const box = words.current.get(focusRequest)
    if (!box) return
    box.focus()
    box.scrollIntoView({ block: "nearest" })
    ui?.focused()
  }, [focusRequest, lines, ui])

  // The line being said stays in view while the video plays, as Tools → Transcript keeps its word in view (Polish/10
  // Part 1). It never pulls the list away while a line has the cursor, or for a moment after the list is scrolled by
  // hand.
  const list = React.useRef<HTMLUListElement>(null)
  const scrolledByHandAt = React.useRef(0)
  React.useEffect(() => {
    if (!playingId || !clock.playing) return
    if (Date.now() - scrolledByHandAt.current < HAND_SCROLL_PAUSE_MS) return
    if (list.current?.contains(document.activeElement)) return
    words.current.get(playingId)?.closest("li")?.scrollIntoView({ block: "nearest" })
  }, [clock, playingId])
  const scrolledByHand = () => {
    scrolledByHandAt.current = Date.now()
  }

  // A filter with nothing left to show goes back to every line.
  const showProblems = onlyProblems && problems.size > 0
  const hourLong = lines.some((line) => line.endMs >= HOUR_MS)
  const shown = showProblems ? lines.filter((line) => problems.has(line.id)) : lines
  const tickedNow = shown.filter((line) => ticked.has(line.id))
  const allShownTicked = shown.length > 0 && shown.every((line) => ticked.has(line.id))

  /** Delete only ever takes lines on screen, so a filter drops the ticks on the lines it hides. */
  function showOnlyProblems(only: boolean) {
    setOnlyProblems(only)
    if (only) setTicked((current) => new Set([...current].filter((id) => problems.has(id))))
  }

  function set(next: Subtitle[], transient = false) {
    dispatch({ type: "SET_SUBTITLES", subtitles: next, transient })
  }

  function addAt(atMs: number) {
    const current = store.getSnapshot().state.subtitles
    const added = addSubtitle(current, atMs, editorId())
    if (typeof added === "string") return showErrorToast(added)
    set(added.lines)
    ui?.focusWords(added.line.id)
  }

  /** Enter in a line's words: into the line straight after it, or a new one in the gap. */
  function nextAfter(id: string) {
    const current = store.getSnapshot().state.subtitles
    const line = current.find((one) => one.id === id)
    if (!line) return
    const next = lineStraightAfter(current, id)
    if (next) ui?.focusWords(next.id)
    else addAt(line.endMs)
  }

  const upload = useSubtitleUpload({
    count: lines.length,
    undoable: true,
    onLines: (next) => {
      if (store.refuseIfLocked()) return
      setTicked(new Set())
      set(next)
    },
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorPanelHeader
        back={back}
        title="Subtitles"
        meta={lines.length ? lines.length.toLocaleString() : null}
        metaPill="beside"
        className="@max-[14rem]/tool:gap-0.5"
        // Add line, Upload a file, Download and Select are icons in the heading, each named on hover (Tyler, 17 Dec
        // 2026: "move all the buttons as icons here"). Still no ⋮ (Tyler, 8 Dec 2026: "remove the 3 dot dropdown
        // ui ... therees not enough things to require this").
        action={
          <div className="flex items-center gap-1 @max-[14rem]/tool:gap-0">
            <Hint label="Add a line at the playhead">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={NARROW_ICON}
                aria-label="Add line"
                onClick={() => addAt(clock.getTime())}
              >
                <PlusIcon />
              </Button>
            </Hint>
            <Hint label="Upload a file">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={NARROW_ICON}
                aria-label="Upload a file"
                onClick={upload.pick}
              >
                <UploadIcon />
              </Button>
            </Hint>
            {lines.length ? (
              <SubtitleDownloadMenu videoId={videoId} lines={lines} beforeRead={saveNow} iconClassName={NARROW_ICON} />
            ) : null}
            {lines.length ? (
              <Hint label={selecting ? "Done selecting" : "Select lines"}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={selecting ? "Done selecting" : "Select lines"}
                  aria-pressed={selecting}
                  className={cn(NARROW_ICON, selecting && "bg-accent")}
                  onClick={() => {
                    if (selecting) setTicked(new Set())
                    setSelecting(!selecting)
                  }}
                >
                  <ListChecksIcon />
                </Button>
              </Hint>
            ) : null}
          </div>
        }
      />
      {upload.element}
      <ScrollArea className="min-h-0 flex-1" onWheel={scrolledByHand} onTouchMove={scrolledByHand}>
        {/* Flush, as every tool's cards sit (tool-panel-frame.tsx; Tyler, 9 Dec 2026, of this panel). */}
        <div data-side-panel-body="" className={"grid grid-cols-[minmax(0,1fr)] " + PANEL_GUTTER}>
          {/* The panel's one section, so no card round it (ToolCard's solo). */}
          <ToolCard
            solo
            icon={<SubtitlesIcon />}
            id="tools-subtitles-lines"
            title="Lines"
            description={lines.length ? undefined : "No subtitles yet. They go to YouTube's CC button, never on the video itself."}
          >
          {/* While selecting, what acts on the ticked lines shows here, in words. Select all takes every line
              shown, the "Needs fixing" ones alone while that filter is on (Polish/10 Part 11). */}
          {selecting ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTicked(allShownTicked ? new Set() : new Set(shown.map((line) => line.id)))}
              >
                <CheckCheckIcon />
                {allShownTicked ? "Clear all" : "Select all"}
              </Button>
              {tickedNow.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    set(removeSubtitles(store.getSnapshot().state.subtitles, tickedNow.map((line) => line.id)))
                    setTicked(new Set())
                  }}
                >
                  <Trash2Icon />
                  Delete {tickedNow.length} {plural(tickedNow.length, "line", "lines")}
                </Button>
              ) : null}
            </div>
          ) : null}
          {lines.length ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which lines">
              <FilterPill pressed={!showProblems} onClick={() => showOnlyProblems(false)}>
                All <span className="tabular-nums">{lines.length}</span>
              </FilterPill>
              {problems.size ? (
                <FilterPill pressed={showProblems} onClick={() => showOnlyProblems(true)}>
                  <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
                  Needs fixing <span className="tabular-nums">{problems.size}</span>
                </FilterPill>
              ) : null}
            </div>
          ) : null}
          {/* The Subscribe button is not a line, so what is wrong with it is said over them (opening-check.ts). */}
          {sticker ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-destructive">
              <p>
                {sticker.words}
                {sticker.move ? null : " There is no room to move it."}
              </p>
              {sticker.move ? (
                <Hint label={`Moves the button to ${subtitleTime(sticker.move.toMs)}, with its sounds.`}>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="text-foreground"
                    onClick={() =>
                      sticker.move &&
                      dispatch({ type: "MOVE_CLIP", clipId: sticker.clipId, toTrackId: sticker.move.trackId, startMs: sticker.move.toMs })
                    }
                  >
                    Move it
                  </Button>
                </Hint>
              ) : null}
            </div>
          ) : null}
          {fit?.clipsMoved && lines.length ? (
            <p className="text-sm text-muted-foreground">
              The clips changed since the last export, so the downloaded times may no longer fit its file. Export again before you upload.
            </p>
          ) : null}
          </ToolCard>
          {/* The lines themselves sit under the card at the panel's full width, as Tyler drew them on 5 Dec 2026
              ("revamp ui"). Inside the grey card a row had about 120px at the panel's narrowest and its words
              were squeezed to one letter a row. With no lines, the card's note says so (Polish/11 Part 12). */}
          {!lines.length ? null : (
            <ul ref={list} className="@container/lines -mx-3 grid" aria-label="Subtitle lines">
              {shown.map((line) => (
                <SubtitleRow
                  key={line.id}
                  line={line}
                  playing={line.id === playingId}
                  hourLong={hourLong}
                  picked={line.id === ui?.picked}
                  ticked={ticked.has(line.id)}
                  selecting={selecting}
                  problems={problems.get(line.id)}
                  // One click on the first moves every one that has to go with it, so only the first has the button.
                  moveIt={
                    line.id !== opening.earlyIds[0]
                      ? undefined
                      : opening.move
                        ? { hint: moveHint(opening.move, "this"), run: () => opening.move && set(opening.move.subtitles) }
                        : null
                  }
                  wordsRef={(box) => {
                    if (box) words.current.set(line.id, box)
                    else words.current.delete(line.id)
                  }}
                  onTick={(on) => {
                    const next = new Set(ticked)
                    if (on) next.add(line.id)
                    else next.delete(line.id)
                    setTicked(next)
                  }}
                  onSeek={() => {
                    ui?.pick(line.id)
                    clock.seek(line.startMs)
                  }}
                  onChange={(patch, transient) =>
                    set(changeSubtitle(store.getSnapshot().state.subtitles, line.id, patch), transient)
                  }
                  onCommit={() => set(store.getSnapshot().state.subtitles)}
                  onDelete={() => set(removeSubtitles(store.getSnapshot().state.subtitles, [line.id]))}
                  onNext={() => nextAfter(line.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

/**
 * One line. In a list 20rem wide or more its times, its words and Delete sit
 * side by side, as Tyler drew them on 5 Dec 2026 ("revamp ui"). In a narrower
 * one, as at the panel's own width, that left the words a letter or two, so
 * there the times and Delete share the first row and the words have the whole
 * width under them (Polish/21 Part 3).
 */
const ROW_SHAPE =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-1 gap-y-1 @min-[20rem]/lines:grid-cols-[auto_minmax(0,1fr)_auto] @min-[20rem]/lines:gap-x-3 @min-[20rem]/lines:gap-y-0"

/** From an hour on a time reads "1:02:03.4", wider than "59:59.9". */
const HOUR_MS = 3_600_000

function SubtitleRow({
  line,
  playing,
  hourLong,
  picked,
  ticked,
  selecting,
  problems,
  moveIt,
  wordsRef,
  onTick,
  onSeek,
  onChange,
  onCommit,
  onDelete,
  onNext,
}: {
  line: Subtitle
  playing: boolean
  /** A line runs past an hour, so every row's time boxes are wide enough for "1:02:03.4". */
  hourLong: boolean
  picked: boolean
  ticked: boolean
  /** Select is on, so every row shows its tick box. */
  selecting: boolean
  problems: string[] | undefined
  /** On the first line that starts too soon after the opening: what puts it right, or null with no room for that. */
  moveIt: { hint: string; run: () => void } | null | undefined
  wordsRef: (box: HTMLTextAreaElement | null) => void
  onTick: (on: boolean) => void
  onSeek: () => void
  onChange: (patch: Partial<Pick<Subtitle, "startMs" | "endMs" | "text">>, transient: boolean) => void
  /** Ends a run of typing as one Undo step. */
  onCommit: () => void
  onDelete: () => void
  onNext: () => void
}) {
  const label = `Subtitle at ${subtitleTime(line.startMs)}`
  const empty = !line.text.trim()
  // "No words" is said by the box itself, in red; anything else goes under the words.
  const said = problems?.filter((problem) => problem !== "No words") ?? []
  return (
    <li
      aria-label={label}
      aria-current={playing || undefined}
      className={cn(
        ROW_SHAPE,
        "items-start px-3 py-2.5 transition-colors",
        problems?.length ? "bg-destructive/5" : playing || picked ? "bg-muted" : "hover:bg-muted/50"
      )}
      onClick={(event) => {
        // A click on the row's own controls does what they do; anywhere else
        // goes to the line, and so does putting the cursor in its words.
        if ((event.target as HTMLElement).closest("button, input, textarea")) return
        onSeek()
      }}
    >
      <div className="flex items-start gap-2">
        {selecting ? (
          <Checkbox
            checked={ticked}
            onCheckedChange={(on) => onTick(on === true)}
            aria-label={`Tick the ${label.toLowerCase()}`}
            className="mt-1"
          />
        ) : null}
        {/* Side by side while both fit, else one over the other. */}
        <div className="flex min-w-0 flex-wrap gap-x-1 @min-[20rem]/lines:grid">
          <TimeField label="Starts" value={line.startMs} wide={hourLong} onCommit={(startMs) => onChange({ startMs }, false)} />
          <TimeField label="Ends" value={line.endMs} wide={hourLong} quiet onCommit={(endMs) => onChange({ endMs }, false)} />
        </div>
      </div>
      <div className="order-last col-span-2 grid min-w-0 gap-1 @min-[20rem]/lines:order-none @min-[20rem]/lines:col-span-1">
        <Textarea
          ref={wordsRef}
          rows={1}
          value={line.text}
          placeholder="Missing text. Type what is said"
          aria-label={`Words of the ${label.toLowerCase()}`}
          aria-invalid={problems?.length ? true : undefined}
          className={cn(
            "field-sizing-content min-h-7 resize-none rounded-sm border-transparent bg-transparent px-1 py-0.5 shadow-none focus-visible:border-input dark:bg-transparent",
            empty && "placeholder:text-destructive"
          )}
          onFocus={onSeek}
          onChange={(event) => onChange({ text: event.target.value }, true)}
          onBlur={onCommit}
          onKeyDown={(event) => {
            // Enter types the next line; Shift and Enter breaks this one in two.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              onCommit()
              onNext()
            }
          }}
        />
        {said.length ? (
          <p className="px-1 text-xs text-destructive">
            {said.join(". ")}.{moveIt === null ? " There is no room to move it before the video ends." : null}
          </p>
        ) : null}
        {moveIt ? (
          <Hint label={moveIt.hint}>
            <Button type="button" variant="outline" size="xs" className="ml-1 justify-self-start" onClick={moveIt.run}>
              Move it
            </Button>
          </Hint>
        ) : null}
      </div>
      <Hint label="Delete this line">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground"
          aria-label={`Delete the ${label.toLowerCase()}`}
          onClick={onDelete}
        >
          <Trash2Icon />
        </Button>
      </Hint>
    </li>
  )
}

/** "All 5" and "Needs fixing 1" over the lines: the one showing is filled. */
function FilterPill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" size="sm" variant={pressed ? "default" : "outline"} aria-pressed={pressed} className="rounded-full" onClick={onClick}>
      {children}
    </Button>
  )
}

/** A start or end, shown as "1:01.2" and typed the same way. Read when the field is left or Enter is pressed. */
function TimeField({
  label,
  value,
  quiet = false,
  wide,
  onCommit,
}: {
  label: string
  value: number
  wide: boolean
  /** The end, under the start and in grey. */
  quiet?: boolean
  onCommit: (ms: number) => void
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const [invalid, setInvalid] = React.useState(false)
  function commit() {
    if (draft === null) return
    const ms = readSubtitleTime(draft)
    if (ms === null) {
      setInvalid(true)
      showErrorToast(`Write the time as minutes and seconds, such as 1:02.5.`)
      return
    }
    setInvalid(false)
    setDraft(null)
    if (ms !== value) onCommit(ms)
  }
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid || undefined}
      inputMode="decimal"
      value={draft ?? subtitleTime(value)}
      className={cn(
        "h-6 rounded-sm border-transparent bg-transparent px-0.5 font-mono text-xs shadow-none tabular-nums focus-visible:border-input md:text-xs dark:bg-transparent @min-[20rem]/lines:px-1 @min-[20rem]/lines:text-sm",
        wide ? "w-[4.5rem] @min-[20rem]/lines:w-[6rem]" : "w-[3.625rem] @min-[20rem]/lines:w-[4.5rem]",
        quiet ? "text-muted-foreground" : "font-medium"
      )}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit()
        if (event.key === "Escape") {
          setDraft(null)
          setInvalid(false)
        }
      }}
    />
  )
}

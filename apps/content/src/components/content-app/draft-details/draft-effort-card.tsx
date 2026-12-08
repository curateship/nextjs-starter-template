import type * as React from "react"
import { Link } from "@tanstack/react-router"
import { ClockIcon, GaugeIcon, SubtitlesIcon, TvMinimalPlayIcon } from "lucide-react"

import { CARD_BUTTON, CardNote, DraftCard, FactRows } from "@/components/content-app/draft-details/draft-card"
import { type DraftPlace, useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { useKeptDescription } from "@/components/video-editor/subtitles-description"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getTrackerErrorMessage, loadEffortBench } from "@/lib/api/content-app/channel-tracker"
import { countTimestamps, EFFORT_CHECK_LABELS, EFFORT_CHECKS, videoEffort } from "@/lib/content-app/channel-tracker/effort"
import { lengthWords } from "@/lib/content-app/channel-tracker/tally"
import type { VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import type { Subtitle } from "@/lib/video/subtitles"

/** "1st", "2nd", "3rd", "11th", "22nd". */
function ordinal(place: number) {
  const tens = place % 100
  const ones = place % 10
  const end = tens >= 11 && tens <= 13 ? "th" : ones === 1 ? "st" : ones === 2 ? "nd" : ones === 3 ? "rd" : "th"
  return `${place}${end}`
}

/**
 * Score your own video (Tyler, 7 Dec 2026, picking "Score your own video";
 * `workspace/docs/tools.md`, "Effort"): the draft held to YT Channel
 * Tracker's three checks, ranked on the same saved list, before it goes up, and
 * where it would rank among the channels filed under its project (every
 * saved channel when none is). Its subtitles are the Subtitles panel's lines
 * and its timestamps the YouTube description's. A guest sees none of it: the
 * tracker is the owner's.
 */
export function DraftEffortCard({ details, subtitles, durationMs }: { details: VideoDraftDetails; subtitles: Subtitle[]; durationMs: number }) {
  const { guest, where, openPanel } = useDraftPlace()
  if (guest) return null
  return <EffortCardBody details={details} subtitles={subtitles} durationMs={durationMs} where={where} openPanel={openPanel} />
}

function EffortCardBody({
  details,
  subtitles,
  durationMs,
  where,
  openPanel,
}: {
  details: VideoDraftDetails
  subtitles: Subtitle[]
  durationMs: number
  where: string
  openPanel: DraftPlace["openPanel"]
}) {
  const bench = useLoad(() => loadEffortBench(details.projectId), getTrackerErrorMessage, { keys: [details.projectId] })
  // In the editor the description follows what Tools saves, as the Description card does.
  const kept = useKeptDescription(details.id)
  const description = where === "editor" ? (kept ?? details.description) : details.description
  const lines = subtitles.length
  const facts = {
    kind: "long" as const,
    durationSeconds: Math.round(durationMs / 1000),
    subtitleLines: lines,
    // Subtitle languages are not scored (Tyler: "languages shouldnt count then").
    subtitleLanguages: lines ? 1 : 0,
    timestamps: countTimestamps(description),
  }
  // The project's channels, or every project's when none of its own are ranked.
  const ownChannels = bench.data ? !bench.data.wholeList : true
  const tracker = (
    <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} asChild>
      <Link to="/admin/projects" search={ownChannels ? { tool: "yt-channel", project: details.projectId } : { tool: "yt-channel" }}>
        <TvMinimalPlayIcon />
        Open YT Channel Tracker
      </Link>
    </Button>
  )

  if (bench.error) {
    return (
      <DraftCard id="effort" title="Effort" icon={<GaugeIcon />}>
        <ErrorRow message={bench.error} onRetry={bench.retry} />
      </DraftCard>
    )
  }
  if (!bench.data) {
    return (
      <DraftCard id="effort" title="Effort" icon={<GaugeIcon />}>
        <LoadingRow label="Reading YT Channel Tracker" />
      </DraftCard>
    )
  }
  const score = videoEffort(facts, bench.data.list)
  if (!score) {
    return (
      <DraftCard id="effort" title="Effort" icon={<GaugeIcon />}>
        <CardNote>
          {facts.durationSeconds > 0
            ? "Tally a channel in YT Channel Tracker first: this video's Effort is ranked against the channels you track."
            : "Add a clip first: Effort measures a video's length, subtitles and timestamps."}
        </CardNote>
        {facts.durationSeconds > 0 ? <div className="flex flex-wrap gap-2">{tracker}</div> : null}
      </DraftCard>
    )
  }
  const { channels, wholeList } = bench.data
  const place = channels.filter((channel) => channel.effort > score.effort).length + 1
  const counted: Record<(typeof EFFORT_CHECKS)[number], string> = {
    subtitles: `${lines.toLocaleString("en-US")} ${lines === 1 ? "line" : "lines"}`,
    // Named, so "0 out of 10 · 0" never reads as a second score (Polish/10 Part 9).
    timestamps: `${facts.timestamps.toLocaleString("en-US")} ${facts.timestamps === 1 ? "timestamp" : "timestamps"}`,
    length: lengthWords(facts.durationSeconds),
  }
  return (
    <DraftCard id="effort" title="Effort" icon={<GaugeIcon />}>
      <div className="grid gap-2">
        <FactRows
          wrap
          rows={[
            // Each score says what it is out of (Polish/10 Part 9). The panel can be under 200px wide, so the score and
            // its count each keep to one line and the value drops under its label when the two don't fit beside it.
            ["Effort", outOfTen(score.effort)],
            ...EFFORT_CHECKS.map((check): [string, React.ReactNode] => [
              EFFORT_CHECK_LABELS[check],
              <>
                <span className="whitespace-nowrap">{outOfTen(score.checks[check])}</span> ·{" "}
                <span className="whitespace-nowrap">{counted[check]}</span>
              </>,
            ]),
          ]}
        />
        <CardNote>
          {channels.length
            ? `${ordinal(place)} of ${channels.length + 1} beside the ${channels.length === 1 ? "channel" : "channels"} ${wholeList ? "you track" : "filed under this project"}, by Effort.`
            : "None of the channels you track has an Effort yet, so there is nothing to rank it among."}{" "}
          Each check is ranked against the channels you track: the most on the list is a 10.
        </CardNote>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* A low check opens the panel that raises it (Polish/10 Part 5); length has no panel. */}
        {openPanel && score.checks.subtitles <= LOW_CHECK ? (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("subtitles")}>
            <SubtitlesIcon />
            Add subtitles
          </Button>
        ) : null}
        {openPanel && score.checks.timestamps <= LOW_CHECK ? (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("description")}>
            <ClockIcon />
            Write timestamps
          </Button>
        ) : null}
        {tracker}
      </div>
    </DraftCard>
  )
}

/** A check at or under this score gets a button to the panel that raises it. */
const LOW_CHECK = 3

/** "5 out of 10". */
function outOfTen(score: number) {
  return `${score} out of 10`
}

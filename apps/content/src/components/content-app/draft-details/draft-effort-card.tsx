import { Link } from "@tanstack/react-router"
import { GaugeIcon, TvMinimalPlayIcon } from "lucide-react"

import { CARD_BUTTON, CardNote, DraftCard, FactRows } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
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
  const { guest, where } = useDraftPlace()
  if (guest) return null
  return <EffortCardBody details={details} subtitles={subtitles} durationMs={durationMs} where={where} />
}

function EffortCardBody({
  details,
  subtitles,
  durationMs,
  where,
}: {
  details: VideoDraftDetails
  subtitles: Subtitle[]
  durationMs: number
  where: string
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
    timestamps: facts.timestamps.toLocaleString("en-US"),
    length: lengthWords(facts.durationSeconds),
  }
  return (
    <DraftCard id="effort" title="Effort" icon={<GaugeIcon />}>
      <div className="grid gap-2">
        <FactRows
          rows={[
            ["Effort", String(score.effort)],
            ...EFFORT_CHECKS.map((check): [string, string] => [EFFORT_CHECK_LABELS[check], `${score.checks[check]} · ${counted[check]}`]),
          ]}
        />
        <CardNote>
          {channels.length
            ? `${ordinal(place)} of ${channels.length + 1} beside the ${channels.length === 1 ? "channel" : "channels"} ${wholeList ? "you track" : "filed under this project"}, by Effort.`
            : "None of the channels you track has an Effort yet, so there is nothing to rank it among."}{" "}
          Each check is ranked against the channels you track: the most on the list is a 10.
        </CardNote>
      </div>
      <div className="flex flex-wrap gap-2">{tracker}</div>
    </DraftCard>
  )
}

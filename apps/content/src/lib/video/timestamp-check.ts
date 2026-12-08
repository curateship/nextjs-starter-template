import { readStamp, TIMESTAMP_GAP_MS } from "./preview-timestamps"
import { chapterTime } from "./youtube-chapters"

/**
 * The YouTube timestamp check (`workspace/docs/timestamps.md`). YouTube
 * splits its play bar into parts only when the description's times follow
 * its rules, and says nothing when they don't. Each broken rule is a line
 * under the Description, like the subtitle check's Needs fixing. It only
 * warns and changes nothing.
 */

/** The fewest times YouTube splits the play bar for. */
const FEWEST_TIMESTAMPS = 3

export type TimestampProblem = {
  /** The line of the description, counted from 0. */
  line: number
  /** The time the line names, so pressing it moves the playhead there. */
  ms: number
  /** The line as typed, trimmed. */
  text: string
  /** What is wrong, in a few words. */
  why: string
}

/** What breaks YouTube's rules in the description's times. None when it has no times at all. */
export function checkTimestamps(words: string, videoMs: number): TimestampProblem[] {
  const stamps = words
    .split("\n")
    .map((line, index) => ({ stamp: readStamp(line, index), text: line.trim() }))
    .filter((entry): entry is { stamp: NonNullable<ReturnType<typeof readStamp>>; text: string } => entry.stamp !== null)
  if (!stamps.length) return []
  const problems: TimestampProblem[] = []
  const first = stamps[0]
  if (first.stamp.ms !== 0) {
    problems.push({ line: first.stamp.index, ms: first.stamp.ms, text: first.text, why: "The first time has to be 0:00." })
  }
  if (stamps.length < FEWEST_TIMESTAMPS) {
    const last = stamps[stamps.length - 1]
    problems.push({ line: last.stamp.index, ms: last.stamp.ms, text: last.text, why: `YouTube needs at least ${FEWEST_TIMESTAMPS} times.` })
  }
  for (let index = 1; index < stamps.length; index++) {
    const { stamp, text } = stamps[index]
    const previous = stamps[index - 1].stamp
    if (stamp.ms < previous.ms) {
      problems.push({ line: stamp.index, ms: stamp.ms, text, why: `Comes before ${chapterTime(previous.ms)}, the time above it.` })
    } else if (stamp.ms - previous.ms < TIMESTAMP_GAP_MS) {
      problems.push({ line: stamp.index, ms: stamp.ms, text, why: `Less than 10 seconds after ${chapterTime(previous.ms)}.` })
    }
  }
  for (const { stamp, text } of stamps) {
    if (videoMs > 0 && stamp.ms >= videoMs) {
      problems.push({ line: stamp.index, ms: stamp.ms, text, why: `Past the end of the video, ${chapterTime(videoMs)}.` })
    }
  }
  // The last part runs to the end, and it needs 10 seconds as every part does.
  const last = stamps[stamps.length - 1]
  if (videoMs > 0 && last.stamp.ms < videoMs && videoMs - last.stamp.ms < TIMESTAMP_GAP_MS && last.stamp.ms > 0) {
    problems.push({ line: last.stamp.index, ms: last.stamp.ms, text: last.text, why: `Less than 10 seconds before the end, ${chapterTime(videoMs)}.` })
  }
  return problems.sort((a, b) => a.line - b.line)
}

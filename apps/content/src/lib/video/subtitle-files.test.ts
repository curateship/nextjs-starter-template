import { describe, expect, it } from "vitest"

import {
  readSubtitleFile,
  subtitleFileKindOf,
  subtitleFileName,
  SUBTITLE_FILE_EMPTY_MESSAGE,
  writeSubtitleFile,
} from "@/lib/video/subtitle-files"

const lines = [
  { startMs: 0, endMs: 1_250, text: "Hello there" },
  { startMs: 2_000, endMs: 3_500, text: "Two lines\nof words" },
  { startMs: 3_723_004, endMs: 3_725_000, text: "An hour in" },
]

describe("writing a subtitle file", () => {
  it("writes an .srt, a .vtt, an .sbv and plain words with the right times", () => {
    expect(writeSubtitleFile("srt", lines)).toBe(
      "1\n00:00:00,000 --> 00:00:01,250\nHello there\n\n2\n00:00:02,000 --> 00:00:03,500\nTwo lines\nof words\n\n3\n01:02:03,004 --> 01:02:05,000\nAn hour in\n"
    )
    expect(writeSubtitleFile("vtt", lines)).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:01.250\nHello there\n\n00:00:02.000 --> 00:00:03.500\nTwo lines\nof words\n\n01:02:03.004 --> 01:02:05.000\nAn hour in\n"
    )
    expect(writeSubtitleFile("sbv", lines)).toBe(
      "0:00:00.000,0:00:01.250\nHello there\n\n0:00:02.000,0:00:03.500\nTwo lines\nof words\n\n1:02:03.004,1:02:05.000\nAn hour in\n"
    )
    expect(writeSubtitleFile("txt", lines)).toBe("Hello there\nTwo lines of words\nAn hour in\n")
  })

  it("leaves out lines with no words or no length, and writes nothing for none", () => {
    expect(writeSubtitleFile("srt", [{ startMs: 0, endMs: 1_000, text: "  " }, { startMs: 5_000, endMs: 4_000, text: "Back" }])).toBe("")
  })

  it("names the file after the video and its language", () => {
    expect(subtitleFileName("How I edit: part 2", "Spanish", "srt")).toBe("How I edit part 2 (Spanish).srt")
    expect(subtitleFileName("", null, "vtt")).toBe("Subtitles.vtt")
    expect(subtitleFileKindOf("Clip.SRT")).toBe("srt")
    expect(subtitleFileKindOf("notes.txt")).toBeNull()
  })
})

describe("reading a subtitle file", () => {
  it("reads back the same lines from each file it writes", () => {
    for (const kind of ["srt", "vtt", "sbv"] as const) {
      expect(readSubtitleFile(writeSubtitleFile(kind, lines))).toEqual({ lines })
    }
  })

  it("copes with a byte order mark, Windows line ends, extra blank lines, styling and times out of order", () => {
    const file = "﻿1\r\n00:00:05,000 --> 00:00:06,000\r\n<i>Later</i> {\\an8}words\r\n\r\n\r\n\r\n2\r\n00:00:01,000 --> 00:00:02,000 align:start\r\n<font color=\"red\">First</font> &amp; best\r\n"
    expect(readSubtitleFile(file)).toEqual({
      lines: [
        { startMs: 1_000, endMs: 2_000, text: "First & best" },
        { startMs: 5_000, endMs: 6_000, text: "Later words" },
      ],
    })
  })

  it("skips a .vtt's notes and styles and reads short times", () => {
    const file = "WEBVTT - made by hand\n\nNOTE about this\n\nSTYLE\n::cue { color: red }\n\nintro\n00:01.500 --> 00:03.000\n<v Sam>Hi</v>\n"
    expect(readSubtitleFile(file)).toEqual({ lines: [{ startMs: 1_500, endMs: 3_000, text: "Hi" }] })
  })

  it("names the first line that went wrong and reads nothing", () => {
    expect(readSubtitleFile("1\n00:00:01,000 --> 00:00:02,000\nFine\n\n2\nnot a time\nWords\n")).toEqual({
      error: 'Line 6 should be a time, such as 00:00:01,000 --> 00:00:03,500, and it reads "not a time".',
    })
    expect(readSubtitleFile("1\n00:00:05,000 --> 00:00:02,000\nBackwards\n")).toEqual({ error: "Line 2 ends before it starts." })
    expect(readSubtitleFile("\n\n")).toEqual({ error: SUBTITLE_FILE_EMPTY_MESSAGE })
  })
})

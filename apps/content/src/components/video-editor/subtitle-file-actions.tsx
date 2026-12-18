import * as React from "react"
import { DownloadIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Hint } from "@/components/video-assets/hint"
import { loadSubtitleExport, type SubtitleExport } from "@/lib/api/video/subtitles"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  readSubtitleFile,
  SUBTITLE_FILE_ACCEPT,
  SUBTITLE_FILE_KIND_MESSAGE,
  SUBTITLE_FILE_KINDS,
  SUBTITLE_FILE_LABEL,
  SUBTITLE_FILE_MAX_BYTES,
  SUBTITLE_FILE_TOO_BIG_MESSAGE,
  subtitleFileKindOf,
  subtitleFileName,
  writeSubtitleFile,
  type SubtitleFileKind,
} from "@/lib/video/subtitle-files"
import { subtitlesInWindow, WHOLE_TIMELINE, type Subtitle } from "@/lib/video/subtitles"
import { editorId } from "@/lib/video/timeline-utils"

/**
 * Upload a file and Download, the same in the Subtitles tab and in an
 * export's window (`workspace/docs/subtitles.md`,
 * Parts 7 to 9).
 */

const NOTHING_TO_DOWNLOAD_MESSAGE = "There is nothing to download yet. Add a line or upload a file first."
const EXPORT_UNREAD_MESSAGE =
  "The export's times could not be read, so the file has the timeline's times. They may not match the exported video. Try again in a moment."
const OUTSIDE_THE_EXPORT_MESSAGE = "None of the subtitles fall inside the part that export drew, so there is nothing to download."

/** Hands the browser a text file to save. */
function downloadTextFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Long enough for the browser to have started the save.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Picking a subtitle file and reading it. A video that already has lines
 * asks before they go. A file that cannot be read says why and changes
 * nothing. Returns the picker and the window to draw.
 */
export function useSubtitleUpload({
  count,
  onLines,
  undoable,
}: {
  /** How many lines the video has now. */
  count: number
  onLines: (lines: Subtitle[]) => void | Promise<void>
  /** In the editor, where Undo brings the old lines back. */
  undoable: boolean
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const [pending, setPending] = React.useState<Subtitle[] | null>(null)

  async function read(file: File) {
    if (!subtitleFileKindOf(file.name)) return showErrorToast(SUBTITLE_FILE_KIND_MESSAGE)
    if (file.size > SUBTITLE_FILE_MAX_BYTES) return showErrorToast(SUBTITLE_FILE_TOO_BIG_MESSAGE)
    let contents: string
    try {
      contents = await file.text()
    } catch {
      return showErrorToast("That file could not be opened. Try picking it again.")
    }
    const answer = readSubtitleFile(contents)
    if ("error" in answer) return showErrorToast(answer.error)
    const lines = answer.lines.map((line) => ({ id: editorId(), ...line }))
    if (count > 0) setPending(lines)
    else await onLines(lines)
  }

  const element = (
    <>
      <input
        ref={input}
        type="file"
        accept={SUBTITLE_FILE_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Cleared, so the same file can be picked again after a fix.
          event.target.value = ""
          if (file) void read(file)
        }}
      />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title="Replace the subtitles?"
        description={`The video's ${count} ${plural(count, "line goes", "lines go")}, and the file's ${pending?.length ?? 0} take their place.${undoable ? " Undo brings the old ones back." : ""}`}
        confirmLabel="Replace"
        destructive
        onConfirm={() => {
          const lines = pending
          setPending(null)
          if (lines) void onLines(lines)
        }}
      />
    </>
  )
  return { pick: () => input.current?.click(), element }
}

/**
 * Download, as an .srt, .vtt, .sbv or plain words. The times fit the newest
 * finished export, or `exportId`'s, and before any export the timeline as it
 * is; the words are always the video's as they are now (Part 9).
 */
export function SubtitleDownloadMenu({
  videoId,
  lines,
  exportId = null,
  beforeRead,
  button,
  iconClassName,
}: {
  videoId: string
  lines: Subtitle[]
  exportId?: string | null
  /** Sends the editor's waiting save first, so the server reads the video as it is. */
  beforeRead?: () => Promise<unknown>
  /** A worded button that opens the menu; an icon button by default. Either turns while the export is read. */
  button?: { label: string; size?: "sm" | "default"; className?: string }
  /** Classes for the icon button, such as the Subtitles heading's narrower size at the panel's narrowest. */
  iconClassName?: string
}) {
  const [busy, setBusy] = React.useState(false)

  async function download(kind: SubtitleFileKind) {
    if (!lines.some((line) => line.text.trim())) return showErrorToast(NOTHING_TO_DOWNLOAD_MESSAGE)
    setBusy(true)
    let fit: SubtitleExport | null = null
    let unread = false
    try {
      await beforeRead?.()
      fit = await loadSubtitleExport(videoId, exportId)
    } catch {
      // Without the export's part the timeline as it is still makes a file, and the error says whose times it has.
      unread = true
    } finally {
      setBusy(false)
    }
    const text = writeSubtitleFile(kind, subtitlesInWindow(lines, fit?.window ?? WHOLE_TIMELINE))
    if (!text) return showErrorToast(fit?.exportId ? OUTSIDE_THE_EXPORT_MESSAGE : NOTHING_TO_DOWNLOAD_MESSAGE)
    downloadTextFile(subtitleFileName(fit?.name ?? "Subtitles", fit?.language ?? null, kind), text)
    if (unread) showErrorToast(EXPORT_UNREAD_MESSAGE)
  }

  const icon = busy ? <Loader2Icon className="motion-safe:animate-spin" /> : <DownloadIcon />
  return (
    <DropdownMenu>
      {button ? (
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size={button.size} className={button.className}>
            {icon}
            {button.label}
          </Button>
        </DropdownMenuTrigger>
      ) : (
        <Hint label="Download the subtitles">
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className={iconClassName} aria-label="Download the subtitles">
              {icon}
            </Button>
          </DropdownMenuTrigger>
        </Hint>
      )}
      <DropdownMenuContent align="end" className="min-w-40">
        {SUBTITLE_FILE_KINDS.map((kind) => (
          <DropdownMenuItem key={kind} onSelect={() => void download(kind)}>
            {SUBTITLE_FILE_LABEL[kind]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

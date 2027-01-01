import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon, UploadIcon } from "lucide-react"

import type { FlowflySearch } from "@/lib/pomodoro/flowfly-search"
import { CheckedField } from "@/components/pomodoro/flowfly/flowfly-forms"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import {
  getCatalogAdminErrorMessage,
  importCatalogFromPixabay,
  importThemeFromYoutubeClip,
  saveCatalogItem,
  uploadCatalogSource,
} from "@/lib/api/pomodoro/admin-catalog"
import { getPixabayKeyErrorMessage, loadPixabayKeyStatus } from "@/lib/api/pomodoro/admin-pixabay"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import {
  CATALOG_ACCEPT,
  CATALOG_BULK_MAX,
  labelFromFilename,
  measureAudioFile,
  soundLengthProblem,
  type CatalogKind,
} from "@/lib/pomodoro/admin-catalog"
import { POMODORO_SETTINGS_TABS } from "@/lib/pomodoro/app-settings"
import { describePixabayRefusal, readPixabayLines, splitPixabayText } from "@/lib/pomodoro/pixabay-links"
import { readStartTime, readYoutubeLink } from "@/lib/pomodoro/youtube-links"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The ways a background or a sound is added, each dropped from the New button:
 * one file, links from Pixabay, or five seconds of a YouTube video. See
 * `workspace/docs/catalog-admin.md`.
 */

export const CATALOG_WORDS: Record<CatalogKind, { one: string; many: string }> = {
  theme: { one: "background", many: "backgrounds" },
  sound: { one: "sound", many: "sounds" },
}

export const FILE_RULES: Record<CatalogKind, string> = {
  sound: "An MP3, WAV or OGG of 2 to 5 minutes. It is evened out for loudness before members hear it.",
  theme: "An MP4 or WebM video. It is shrunk to 720p, and the frame halfway through it becomes the still.",
}

/** Why a file can't be used, read in the browser before it is sent. Null when it can. */
export async function fileProblem(kind: CatalogKind, file: File): Promise<string | null> {
  if (kind !== "sound") return null
  try {
    return soundLengthProblem(await measureAudioFile(file))
  } catch (error) {
    return getCatalogAdminErrorMessage(error)
  }
}

type Source = { path: string; kind: "audio" | "video" | "image"; name: string }

/** New background and New sound: the file and its name. The rest is filled in on the right. */
export function NewCatalogView({
  kind,
  onCreated,
  dropdown: { back, onLeave, onClose },
}: {
  kind: CatalogKind
  /** Reads the list again and opens the new one. */
  onCreated: (id: string) => Promise<unknown>
  dropdown: ActionView
}) {
  const { one } = CATALOG_WORDS[kind]
  const [name, setName] = React.useState("")
  const [source, setSource] = React.useState<Source | null>(null)
  const [nameProblem, setNameProblem] = React.useState<string | null>(null)
  const [wrongFile, setWrongFile] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState<"file" | "save" | null>(null)
  const input = React.useRef<HTMLInputElement>(null)

  const choose = async (file: File) => {
    setBusy("file")
    try {
      const problem = await fileProblem(kind, file)
      setWrongFile(problem)
      if (problem) return
      const stored = await uploadCatalogSource(file)
      setSource({ path: stored.path, kind: stored.kind, name: file.name })
      setName((was) => was || labelFromFilename(file.name))
      setNameProblem(null)
    } catch (error) {
      setWrongFile(getCatalogAdminErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }
  const submit = async () => {
    if (!name.trim()) return setNameProblem(`Give the ${one} a name.`)
    setBusy("save")
    try {
      const made = await saveCatalogItem({
        id: null,
        kind,
        label: name,
        descriptor: kind === "sound" ? "ambient" : source?.kind === "video" ? "video" : "static",
        locked: false,
        status: "draft",
        artist: null,
        sourceUrl: null,
        licence: null,
        licenceNote: null,
        source: source && { path: source.path, kind: source.kind },
      })
      await onCreated(made.id)
      onClose()
    } catch (error) {
      showErrorToast(getCatalogAdminErrorMessage(error))
      setBusy(null)
    }
  }

  return (
    <DropdownView
      title={`New ${one}`}
      tip="It starts as a draft, which only admins see."
      back={back}
      dirty={Boolean(name.trim() || source)}
      busy={busy !== null}
      onLeave={onLeave}
      onSubmit={() => void submit()}
      footer={<FormButtons submitLabel={`Create ${one}`} busy={busy === "save"} disabled={busy === "file"} onCancel={onLeave} />}
    >
      <CheckedField label="File" hint={FILE_RULES[kind]} problem={wrongFile}>
        {(field) => (
          <div className="flex min-w-0 items-center gap-2">
            <input
              ref={input}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              accept={CATALOG_ACCEPT[kind]}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void choose(file)
              }}
            />
            <Button {...field} type="button" variant="outline" disabled={busy !== null} onClick={() => input.current?.click()}>
              {busy === "file" ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}
              {source ? "Replace file" : "Choose file"}
            </Button>
            {source ? <span className="min-w-0 truncate text-sm text-muted-foreground">{source.name}</span> : null}
          </div>
        )}
      </CheckedField>
      <CheckedField label="Name" problem={nameProblem}>
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            maxLength={60}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setNameProblem(null)
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}

/** Past this many refusals the message gives counts and the lines stay in the box. */
const REFUSALS_IN_TOAST = 3
type Refusal = { line: number; reason: string }

/**
 * "Import Pixabay links": up to 25 pixabay.com links, one per line, and each
 * good one becomes a draft. Every line is read as it is typed and its problem
 * shown under the box. Import sends only the good lines; the server reads them
 * again and refuses any already in the catalogue. Backgrounds need the Pixabay
 * key, because their pictures and videos are fetched. Sounds do not: a music
 * link is a draft that waits for the MP3 the admin downloads (Tyler, 9 Oct 2026).
 */
export function PixabayImportView({
  kind,
  onImported,
  dropdown: { back, onLeave, onClose },
}: {
  kind: CatalogKind
  /** Reads the list again; awaited before the dropdown closes. */
  onImported: () => Promise<unknown>
  dropdown: ActionView
}) {
  const words = CATALOG_WORDS[kind]
  const [text, setText] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  // The server's refusals from the last import, by the link they were about,
  // so they stay under the right line after the box is rewritten.
  const [serverReasons, setServerReasons] = React.useState<Map<string, string>>(() => new Map())
  const needsKey = kind === "theme"
  const key = useLoad(async () => (needsKey ? loadPixabayKeyStatus() : null), getPixabayKeyErrorMessage)
  const linesId = React.useId()

  const lines = splitPixabayText(text)
  const read = readPixabayLines(lines, kind)
  const refusals: Refusal[] = read.flatMap((entry) => {
    if (!entry.ok) return [{ line: entry.line, reason: entry.reason }]
    const reason = serverReasons.get(entry.url)
    return reason ? [{ line: entry.line, reason }] : []
  })
  const good = read.filter((entry) => entry.ok && !serverReasons.has(entry.url))

  const submit = async () => {
    if (!lines.length) return setProblem("Paste at least one pixabay.com link.")
    if (lines.length > CATALOG_BULK_MAX)
      return setProblem(`Paste up to ${CATALOG_BULK_MAX} links at a time. This list has ${lines.length}.`)
    if (!good.length) return setProblem("None of these lines can be imported.")
    setBusy(true)
    try {
      const result = await importCatalogFromPixabay(
        kind,
        good.map((entry) => ({ line: entry.line, url: entry.url }))
      )
      const refused = [...refusals, ...result.refused].sort((a, b) => a.line - b.line)
      // Only partly done when some lines were refused, so the refusals are said.
      if (!result.added || refused.length) showErrorToast(describeImport(words, kind, result.added, refused))
      await onImported()
      if (result.added && refused.length <= REFUSALS_IN_TOAST) return onClose()
      // Only the refused lines stay, each with its reason under the box.
      const refusedLines = new Set(refused.map((refusal) => refusal.line))
      const byLine = new Map(result.refused.map((refusal) => [refusal.line, refusal.reason]))
      const kept = lines.filter((entry) => refusedLines.has(entry.line))
      setServerReasons(
        new Map(
          kept.flatMap((entry) => {
            const reason = byLine.get(entry.line)
            return reason ? [[entry.url, reason] as const] : []
          })
        )
      )
      setText(kept.map((entry) => entry.url).join("\n"))
    } catch (error) {
      showErrorToast(getCatalogAdminErrorMessage(error))
    }
    setBusy(false)
  }

  const noKey = !needsKey
    ? null
    : key.data?.unreadable
      ? "The saved Pixabay key can no longer be read. Paste it again in the left ⋮, on Pixabay key."
      : key.data && !key.data.configured
        ? "Add the Pixabay API key in the left ⋮ first."
        : null
  const ready = !needsKey || Boolean(key.data && !noKey)

  return (
    <DropdownView
      title="Import Pixabay links"
      tip={
        kind === "theme"
          ? "Each photo or video link becomes a draft background. Its picture or video, artist and tags are fetched from Pixabay within a minute or two."
          : "Each music or sound effect link becomes a draft sound with its name, source link and licence. Pixabay does not let its music be fetched, so download each MP3 from the link and add it with Replace file."
      }
      back={back}
      dirty={Boolean(text.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={ready ? () => void submit() : undefined}
      footer={ready ? <FormButtons submitLabel="Import" busy={busy} onCancel={onLeave} /> : undefined}
    >
      {key.error ? (
        <ErrorRow message={key.error} onRetry={key.retry} />
      ) : noKey ? (
        <div className="grid justify-items-start gap-2">
          <p role="alert" className="text-sm">
            {noKey}
          </p>
          <Button type="button" variant="outline" asChild>
            <Link to="/admin/flowfly" search={(now: FlowflySearch) => ({ ...now, settings: POMODORO_SETTINGS_TABS.pixabay })}>
              Open the Pixabay settings
            </Link>
          </Button>
        </div>
      ) : !ready ? (
        <LoadingRow label="Checking the Pixabay key…" />
      ) : (
        <>
          <CheckedField
            label="Pixabay links"
            hint={`Up to ${CATALOG_BULK_MAX} pixabay.com page links, one per line. Each is added as a draft with the licence set to Free to use.`}
            problem={problem}
          >
            {(field) => (
              <Textarea
                {...field}
                aria-describedby={[field["aria-describedby"], linesId].filter(Boolean).join(" ")}
                rows={3}
                className="max-h-80"
                placeholder={
                  kind === "theme" ? "https://pixabay.com/videos/rain-window-28470/" : "https://pixabay.com/music/lofi-chill-beats-573883/"
                }
                value={text}
                spellCheck={false}
                onChange={(event) => {
                  setProblem(null)
                  setText(event.target.value)
                }}
              />
            )}
          </CheckedField>
          <div id={linesId} className="grid gap-1 text-sm">
            <p className="text-muted-foreground">
              {lines.length
                ? `${good.length} of ${lines.length} ${plural(lines.length, "line is", "lines are")} ready to import.`
                : "Nothing pasted yet."}
            </p>
            {refusals.length ? (
              <ul className="grid gap-1 text-destructive">
                {refusals.map((refusal) => (
                  <li key={refusal.line}>{describePixabayRefusal(refusal)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </>
      )}
    </DropdownView>
  )
}

/**
 * The line after an import: "18 backgrounds added as drafts. 2 were refused:
 * line 4 is not a pixabay.com link; line 9 is already in the catalogue as
 * Forest fog." Semicolons, because a reason can hold a comma of its own.
 */
function describeImport(words: { one: string; many: string }, kind: CatalogKind, added: number, refused: Refusal[]) {
  const parts = [`${added} ${plural(added, `${words.one} added as a draft`, `${words.many} added as drafts`)}.`]
  if (kind === "sound" && added) parts.push(added === 1 ? "It needs its file from Pixabay." : "Each needs its file from Pixabay.")
  if (refused.length > REFUSALS_IN_TOAST) parts.push(`${refused.length} were refused. Their lines are left in the box with the reasons.`)
  else if (refused.length)
    parts.push(
      `${refused.length} ${plural(refused.length, "was", "were")} refused: ${refused
        .map((refusal) => `line ${refusal.line} ${refusal.reason}`)
        .join("; ")}.`
    )
  return parts.join(" ")
}

/**
 * "Import a YouTube clip": one link and a start time become a draft background
 * holding those 5 seconds, with no sound. Backgrounds only, and admins only
 * (Tyler, 10 Oct 2026). The server reads both again and refuses a stretch
 * already in the catalogue, and that refusal shows under the link.
 */
export function YoutubeClipView({
  onImported,
  dropdown: { back, onLeave, onClose },
}: {
  onImported: () => Promise<unknown>
  dropdown: ActionView
}) {
  const [link, setLink] = React.useState("")
  const [start, setStart] = React.useState("")
  const [problem, setProblem] = React.useState<{ link: string | null; start: string | null }>({ link: null, start: null })
  const [busy, setBusy] = React.useState(false)

  const linkProblem = () => {
    const read = readYoutubeLink(link)
    return read.ok ? null : read.reason
  }
  const startProblem = () => {
    const read = readStartTime(start)
    return read.ok ? null : read.reason
  }
  const submit = async () => {
    const wrong = { link: linkProblem(), start: startProblem() }
    setProblem(wrong)
    if (wrong.link || wrong.start) return
    setBusy(true)
    try {
      const result = await importThemeFromYoutubeClip(link, start)
      if (!result.ok) {
        setProblem({ link: result.field === "link" ? result.reason : null, start: result.field === "link" ? null : result.reason })
        setBusy(false)
        return
      }
      await onImported()
      onClose()
    } catch (error) {
      showErrorToast(getCatalogAdminErrorMessage(error))
      setBusy(false)
    }
  }

  return (
    <DropdownView
      title="Import a YouTube video"
      tip="The 5 seconds from the start you pick become a draft background, with no sound. The clip, its name and its channel arrive within a minute or two."
      back={back}
      dirty={Boolean(link.trim() || start.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void submit()}
      footer={<FormButtons submitLabel="Create background" busy={busy} onCancel={onLeave} />}
    >
      <p className="text-sm text-muted-foreground">
        Only use videos you own or that are marked Creative Commons. Set the licence on the background before making it live.
      </p>
      <CheckedField label="YouTube link" problem={problem.link}>
        {(field) => (
          <Input
            {...field}
            type="url"
            autoFocus
            maxLength={500}
            placeholder="https://www.youtube.com/watch?v=…"
            value={link}
            spellCheck={false}
            onChange={(event) => {
              setLink(event.target.value)
              setProblem((was) => ({ ...was, link: null }))
            }}
          />
        )}
      </CheckedField>
      <CheckedField label="Start at" hint="Left empty, the clip starts at the time in the link, or at 0:00." problem={problem.start}>
        {(field) => (
          <Input
            {...field}
            inputMode="numeric"
            maxLength={20}
            placeholder="1:35"
            value={start}
            onChange={(event) => {
              setStart(event.target.value)
              // A refused stretch is the link and start together, so a new start may well be let through.
              setProblem({ link: null, start: null })
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}

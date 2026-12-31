import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { useNewsletterEditor, type DraftEditor, type TemplateEditor } from "@/components/newsletters/newsletter-editor"
import { PlaceBox } from "@/components/newsletters/place-box"
import { DropdownAt } from "@/components/shared/dropdown-view"
import { useDropdownAt } from "@/components/shared/use-dropdown-at"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import type { AppEmailBlockProps } from "@/lib/app-options"
import type { AppEmailBlockContent } from "@/lib/broadcasts/blocks"
import { escapeHtml } from "@/lib/email/escape-html"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import { newsletterBlockLabel, newsletterBlockName } from "@/lib/newsletters/block-kinds"
import {
  isPlaceBlock,
  readBlockContent,
  readIntroContent,
  readNumbersContent,
  readPlacesContent,
  readSendUsContent,
  withFilling,
  type NewsletterBlock,
  type NewsletterPlace,
} from "@/lib/newsletters/block-types"
import { blockRows, linked, type DrawWords } from "@/lib/newsletters/email-html"
import { wordPieces } from "@/lib/newsletters/word-pieces"
import { cn } from "@/lib/utils"

/**
 * A Newsletters block in the editor (task newsletters/01, Part 12): the very rows
 * the server mails, one by one. **Everything only the editor shows is added here,
 * around those rows:** why a place was picked, what changed since, a name nobody
 * knows and a banned word. None of it can reach the email.
 */
export function newsletterBlockDrawing(kind: NewsletterBlock) {
  return function NewsletterBlockDrawing(props: AppEmailBlockProps) {
    const editor = useNewsletterEditor()
    if (props.disabled || !editor) return <BlockRows kind={kind} content={props.content} appName={props.appName} />
    return editor.kind === "template" ? <TemplateBlock kind={kind} editor={editor} {...props} /> : <DraftBlock kind={kind} editor={editor} {...props} />
  }
}

function BlockRows({
  kind,
  content,
  appName,
  draw,
  drawPlace,
}: {
  kind: NewsletterBlock
  content: AppEmailBlockContent
  appName: string
  draw?: DrawWords
  /** What goes round a place's row, such as its note. */
  drawPlace?: (key: string, row: React.ReactNode) => React.ReactNode
}) {
  const { background, space } = readBlockContent(kind, content)
  const rows = blockRows(kind, content, appName, draw)
  if (!rows.length) return null
  return (
    <div className="dark:!bg-transparent" style={{ backgroundColor: background, padding: space }}>
      {rows.map(({ id, place, html }) => {
        const row = (
          <div
            data-email-html=""
            className="[&_a]:pointer-events-none [&_mark]:bg-amber-100 [&_mark]:text-inherit [&_mark]:underline [&_mark]:decoration-amber-500 [&_mark]:decoration-wavy"
            // Built by our own code from words that were escaped on the way in.
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )
        return <React.Fragment key={id}>{place && drawPlace ? drawPlace(place, row) : row}</React.Fragment>
      })}
    </div>
  )
}

function DraftBlock({ kind, editor, blockId, content, appName, onChange }: AppEmailBlockProps & { kind: NewsletterBlock; editor: DraftEditor }) {
  const { shown, show, viewRef } = useDropdownAt<string>()
  const doing = editor.busy.get(blockId)
  const places = isPlaceBlock(kind) ? readPlacesContent(kind, content).places : []
  const byKey = new Map(places.map((place) => [place.key, place]))
  // The site's own words about a place are the site's. Only what the AI wrote is marked.
  const own = new Set(places.map((place) => place.own.trim()))
  const marks = { banned: editor.choices?.banned ?? [], realNames: editor.realNames }
  const draw: DrawWords = (text, names) =>
    wordPieces(text, names, own.has(text) ? undefined : marks)
      .map((piece) => {
        if (piece.href) return linked(piece.text, piece.href)
        return piece.unknown || piece.banned ? `<mark>${escapeHtml(piece.text)}</mark>` : escapeHtml(piece.text)
      })
      .join("")
  const open = shown ? byKey.get(shown.what) : undefined

  return (
    <div className="relative" data-newsletter-block={blockId}>
      <div className={cn(doing && "opacity-40")} inert={Boolean(doing)} aria-busy={doing ? true : undefined}>
        {blockRows(kind, content, appName).length ? (
          <BlockRows
            kind={kind}
            content={content}
            appName={appName}
            draw={draw}
            drawPlace={(key, row) => {
              const place = byKey.get(key)
              return place ? (
                <PlaceRow place={place} change={editor.changes.get(key)?.what} open={shown?.what === key} onOpen={(row) => show(key, row)}>
                  {row}
                </PlaceRow>
              ) : (
                row
              )
            }}
          />
        ) : (
          <EmptyDraftBlock kind={kind} content={content} onFill={() => void (kind === "intro" ? editor.writeAgain(blockId, "") : editor.fillAgain(blockId))} />
        )}
      </div>
      {doing ? (
        <div role="status" className="absolute inset-0 grid place-items-center">
          <span className="flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm shadow-sm">
            <Loader2Icon className="size-4 animate-spin" />
            {doing}
          </span>
        </div>
      ) : null}
      {shown && open && isPlaceBlock(kind) ? (
        <DropdownAt key={shown.nth} spot={shown.spot} viewRef={viewRef} label={open.name} onClose={shown.close}>
          <PlaceBox kind={kind} blockId={blockId} place={open} editor={editor} onChange={onChange} onClose={shown.close} />
        </DropdownAt>
      ) : null}
    </div>
  )
}

/** A place in a draft: a click opens its box, and its note is under it. */
function PlaceRow({
  place,
  change,
  open,
  onOpen,
  children,
}: {
  place: NewsletterPlace
  /** "was cancelled", when its record says something else now. */
  change: string | undefined
  open: boolean
  onOpen: (row: HTMLElement) => void
  children: React.ReactNode
}) {
  return (
    <div
      data-newsletter-place={place.key}
      role="button"
      tabIndex={0}
      aria-label={`Change ${place.name}`}
      aria-expanded={open}
      className={cn(
        "-mx-2 cursor-pointer rounded-md px-2 outline-none hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring",
        open && "bg-foreground/4"
      )}
      onClick={(event) => {
        // The block behind it would take the click and be picked.
        event.preventDefault()
        event.stopPropagation()
        onOpen(event.currentTarget)
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        onOpen(event.currentTarget)
      }}
    >
      {children}
      {place.why || change ? (
        <div className="-mt-3 flex flex-wrap gap-1.5 pb-4 font-sans text-xs">
          {place.why ? <span className="rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">{place.why}</span> : null}
          {change ? (
            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
              {change[0].toUpperCase()}
              {change.slice(1)}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function EmptyNote({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 px-5 py-6 text-center text-sm text-muted-foreground">
      <p className="max-w-80">{children}</p>
      {action}
    </div>
  )
}

/** An empty block has no heading to tell it by, so its note says which one it is. */
const blockTitle = (kind: NewsletterBlock, content: AppEmailBlockContent) => {
  const { heading } = readBlockContent(kind, content) as { heading?: string }
  return heading?.trim() || newsletterBlockName(kind, content) || newsletterBlockLabel(kind)
}

function EmptyDraftBlock({ kind, content, onFill }: { kind: NewsletterBlock; content: AppEmailBlockContent; onFill: () => void }) {
  const fill = (label: string) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={(event) => {
        event.stopPropagation()
        onFill()
      }}
    >
      {label}
    </Button>
  )
  if (kind === "intro") return <EmptyNote action={fill("Write it")}>The Intro has no words yet, so it is left out of the email.</EmptyNote>
  if (kind === "numbers" && Object.keys(readNumbersContent(content).counts).length) {
    return <EmptyNote>No count is ticked in the settings of {quoteOneLine(blockTitle(kind, content))}, so it is left out of the email.</EmptyNote>
  }
  if (kind === "send-us" && readSendUsContent(content).links.length) {
    return <EmptyNote>No form is ticked in the settings of {quoteOneLine(blockTitle(kind, content))}, so it is left out of the email.</EmptyNote>
  }
  return <EmptyNote action={fill("Fill it")}>Nothing is in {quoteOneLine(blockTitle(kind, content))}, so it is left out of the email.</EmptyNote>
}

/** A block of a template, drawn with what a draft written today would hold (Part 24). */
function TemplateBlock({ kind, editor, blockId, content, appName }: AppEmailBlockProps & { kind: NewsletterBlock; editor: TemplateEditor }) {
  if (kind === "intro") return <TemplateIntro content={content} appName={appName} />
  const today = editor.view?.[blockId]
  if (!today) {
    if (editor.viewError) return <ErrorRow message={editor.viewError} onRetry={editor.readView} />
    return editor.view ? <EmptyNote>Reading what is on the site…</EmptyNote> : <div className="h-24" />
  }
  if (today.switchedOff) return <EmptyNote>The page of {quoteOneLine(blockTitle(kind, content))} is not open to everyone. Drafts leave this block out.</EmptyNote>
  const drawn = withFilling(kind, content, today.content)
  return (
    <>
      {today.lost.map((words) => (
        <p key={words} className="bg-amber-100 px-5 py-2 text-sm text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
          {words}
        </p>
      ))}
      {blockRows(kind, drawn, appName).length ? (
        <BlockRows kind={kind} content={drawn} appName={appName} />
      ) : (
        <EmptyNote>{quoteOneLine(blockTitle(kind, content))} has nothing to show today. A draft leaves it out until it does.</EmptyNote>
      )}
    </>
  )
}

function TemplateIntro({ content, appName }: { content: AppEmailBlockContent; appName: string }) {
  const { count, signOff, weather, background, space } = readIntroContent(content)
  return (
    <div className="grid gap-2 text-sm text-muted-foreground dark:!bg-transparent" style={{ backgroundColor: background, padding: space }}>
      <p>The AI writes the Intro with each draft: a greeting, then what is worth knowing that week{weather ? ", with the weather on a day worth mentioning" : ""}.</p>
      {count ? (
        <p>
          Under it go up to {count} {plural(count, "highlight")} from the blocks below.
        </p>
      ) : null}
      {signOff.trim() ? (
        <p>
          Signed by {signOff.trim()}, {appName}.
        </p>
      ) : null}
    </div>
  )
}

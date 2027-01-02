import * as React from "react"

import { RecordCollapseAll, RecordCollapseAllButton } from "@/components/shared/collapse-all"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { HeaderBack } from "@/components/shared/header-back"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { RecordStatusDot, RecordStatusProvider, type RecordStatus } from "@/components/shared/record-status"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { WholeWhenCut } from "@/components/shared/whole-when-cut"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What stands at the start of a record's header: an icon, or a person's own picture. Exported for an app that builds the value apart from the frame. */
export type RecordAvatar = React.ReactNode | { picture: React.ReactNode }

const isPicture = (avatar: RecordAvatar): avatar is { picture: React.ReactNode } =>
  typeof avatar === "object" && avatar !== null && "picture" in avatar

/** How many records have been opened, so each one's scrolling box has a name of its own. */
let openings = 0

/**
 * The CRM's one right-panel shape (the Admin 3 panel design, "Right panel";
 * Tyler, 7 Nov 2026: "The Ui is all over the place"). Every record opened on
 * the right is drawn in it: a person, a lead, a newsletter, a template, one of
 * the app's own emails, an outbox email. The conversation panel is the model
 * it was taken from.
 *
 * - **Header:** the record's avatar or icon, its name and one muted line, then
 *   its own buttons (the record ⋮ last), then the icon that folds or opens
 *   every section, then the button that hides the panel, at the edge.
 *   In a panel too narrow for a record with buttons of its own, the fold icon
 *   goes first and then the picture, so the hide button is never cut off.
 *   With `back`, the shared back arrow stands in the avatar's place.
 *   With `onRename`, a click on the name turns it into a box to rename it.
 *   A name that is cut says the whole of itself when it is pointed at.
 *   A coloured dot after the name says how the record stands (`status`), and
 *   turns orange while something needs a look (`record-status.tsx`).
 *   Wrapped in its own div so the shell's table line never matches it.
 * - **No line under the header** (Tyler, 30 Dec 2026: "remove all these labels
 *   below the header. If its important then put it in the details block"). How
 *   a record stands is Details' Status line. `state` still draws one for the
 *   apps' own records that have not moved it.
 * - **Tabs** (`tabs`): a row of its own between the header and the body, for a
 *   record with more than one page, such as a lead's Chat and Profile (Tyler,
 *   18 Nov 2026: "and the tabs to be subheader").
 * - **Body:** the record, in the panel gutter.
 * - **Footer:** its buttons alone, at the right. No buttons, no footer.
 */
export function RecordFrame({
  avatar,
  back,
  title,
  line,
  status,
  actions,
  state,
  tabs,
  body,
  bodyClassName,
  bare = false,
  footer,
  hideLabel,
  collapse = true,
  onRename,
  titleEnd,
}: {
  /** Initials as text, drawn in a circle, an icon, drawn bare, or the person's own picture, round at 32px. */
  avatar: RecordAvatar
  /**
   * The way back to what this record was opened from, such as one email of a
   * sequence back to its emails. The shared arrow (`HeaderBack`) then stands
   * where the avatar would, and is never hidden in a narrow panel.
   */
  back?: { label: string; onClick: () => void }
  title: string
  line?: string | null
  /** How it stands, as the dot after its name. */
  status?: RecordStatus
  /** The record's own header buttons, the ⋮ last. */
  actions?: React.ReactNode
  /** Only for apps' own records that have not moved it into Details yet. */
  state?: React.ReactNode
  /** The record's own tabs, in a row under its header. */
  tabs?: React.ReactNode
  body: React.ReactNode
  bodyClassName?: string
  /** The body draws its own scrolling, as the email page does. */
  bare?: boolean
  footer?: React.ReactNode
  /** "Hide the person". */
  hideLabel: string
  /**
   * The button that hides the panel, at the edge. Off when the frame is drawn in the
   * middle rather than the right, as an automation's email page is.
   */
  collapse?: boolean
  /**
   * Makes the name renamable in place: a click turns it into a box, Enter or
   * leaving it saves, Escape keeps the old name. Throws to keep the box open,
   * having said why itself (Tyler, 3 Dec 2026: "i should be able to cliuck on
   * the name on the right panel and rename the project or flow").
   */
  onRename?: (name: string) => Promise<void>
  /** Right after the name, such as the "i" that holds a tip about the record. */
  titleEnd?: React.ReactNode
}) {
  const cover = useRightCover()
  const frameRef = React.useRef<HTMLDivElement>(null)
  // The router gives a page's scrolling boxes the place the last page left them
  // at, matched by where they sit, so the next record opened scrolled down. A
  // name of its own for each opening matches nothing, and it starts at its top.
  React.useLayoutEffect(() => {
    const opening = ++openings
    frameRef.current
      ?.querySelectorAll("[data-slot=scroll-area-viewport]")
      .forEach((box, index) => box.setAttribute("data-scroll-restoration-id", `record-${opening}-${index}`))
  }, [])
  return (
    <RecordCollapseAll>
    <RecordStatusProvider>
    <div ref={frameRef} className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RightPanelCover />
      <div className="@container">
        <DashboardCardHeader className={cn("gap-2", cover && "border-b-transparent")}>
          {back ? (
            // The arrow is drawn where a record's icon is: the button's own 4px
            // pull is put back, and 4px of the space after it is taken off.
            <span className="-mr-1 ml-1 flex shrink-0">
              <HeaderBack label={back.label} onClick={back.onClick} />
            </span>
          ) : typeof avatar === "string" ? (
            // 32px, up from 24 (Tyler, 7 Nov 2026: "increase avatar size").
            <Avatar className={cn("shrink-0", actions && "@max-[10.25rem]:hidden")}>
              <AvatarFallback className="text-xs font-medium">{avatar}</AvatarFallback>
            </Avatar>
          ) : isPicture(avatar) ? (
            <span
              data-slot="record-picture"
              className={cn("flex size-8 shrink-0 overflow-hidden rounded-full [&>*]:size-full", actions && "@max-[10.25rem]:hidden")}
            >
              {avatar.picture}
            </span>
          ) : (
            // An icon stands on its own, with no circle behind it (Tyler,
            // 7 Nov 2026: "remove icon bg"). A person's initials keep theirs.
            <span
              className={cn(
                "ml-1 flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4",
                actions && "@max-[10.25rem]:hidden"
              )}
            >
              {avatar}
            </span>
          )}
          {/* Up and down 1px, or two lines of words make this header 2px taller
              than the left panel's, and the headings under them don't line up. */}
          <span className="-my-px grid min-w-0 flex-1 leading-tight">
            <span className="flex min-w-0 items-center gap-1">
              {onRename ? (
                <RenamableTitle key={title} title={title} onRename={onRename} />
              ) : (
                <WholeWhenCut full={title}>
                  <h2 className="font-heading truncate text-[0.891rem] font-medium">{title}</h2>
                </WholeWhenCut>
              )}
              <RecordStatusDot status={status} />
              {titleEnd}
            </span>
            {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
          </span>
          {actions}
          <span className={cn("contents", actions && "@max-[12.5rem]:hidden")}>
            <RecordCollapseAllButton />
          </span>
          {collapse ? <SidePanelCollapseButton side="right" label={hideLabel} /> : null}
        </DashboardCardHeader>
      </div>
      {state ? <PanelStateLine>{state}</PanelStateLine> : null}
      {tabs ? (
        // A container, so a tab can shorten its name in a narrow panel.
        <div data-slot="record-tabs" className="@container flex h-12 shrink-0 items-stretch border-b px-4">
          {tabs}
        </div>
      ) : null}
      {bare ? (
        <div className={cn("flex min-h-0 flex-1 flex-col", bodyClassName)}>{body}</div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start", PANEL_GUTTER, bodyClassName)}>
            {body}
          </div>
        </ScrollArea>
      )}
      {footer ? (
        <div
          className={cn(
            // Light grey on every record (Tyler, 30 Dec 2026: "make sure all the footer bg is light gray too").
            "flex shrink-0 flex-wrap items-center gap-2 border-t bg-muted/50",
            // With its state on top the footer holds buttons alone.
            state && "justify-end",
            PANEL_FOOTER_PADDING
          )}
        >
          {footer}
        </div>
      ) : null}
    </div>
    </RecordStatusProvider>
    </RecordCollapseAll>
  )
}

/** The header's name, which a click turns into a box to rename it. */
function RenamableTitle({ title, onRename }: { title: string; onRename: (name: string) => Promise<void> }) {
  const [editing, setEditing] = React.useState(false)
  const [text, setText] = React.useState(title)
  const [saving, setSaving] = React.useState(false)
  // Enter and then the box losing focus must not save twice.
  const savingNow = React.useRef(false)

  async function finish() {
    if (savingNow.current) return
    const next = text.trim()
    if (!next || next === title) {
      setText(title)
      setEditing(false)
      return
    }
    savingNow.current = true
    setSaving(true)
    try {
      await onRename(next)
      setEditing(false)
    } catch {
      // The caller has said why; the box stays open on what was typed.
    } finally {
      savingNow.current = false
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <h2 className="font-heading min-w-0 text-[0.891rem] font-medium">
        <WholeWhenCut full={title}>
          <button
            type="button"
            aria-label={`Rename ${title}`}
            className="block max-w-full cursor-text truncate rounded-sm text-left hover:underline hover:decoration-muted-foreground/50 hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={() => setEditing(true)}
          >
            {title}
          </button>
        </WholeWhenCut>
      </h2>
    )
  }
  return (
    <Input
      aria-label="Name"
      autoFocus
      value={text}
      disabled={saving}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => void finish()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          void finish()
        } else if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          setText(title)
          setEditing(false)
        }
      }}
      className="font-heading h-7 px-1.5 text-[0.891rem] font-medium md:text-[0.891rem]"
    />
  )
}

/** The line under the header: the record's state, and a second fact at the far end. A narrow panel stacks them. */
export function PanelStateLine({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      data-slot="panel-state"
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b px-3.75 py-2 text-xs",
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * The old place for a record's state, the footer's left side. Only for apps'
 * own panels that have not moved it to `state` yet; new ones use `state`.
 */
export function FooterState({ children }: { children: React.ReactNode }) {
  // At least 8rem, so a narrow panel wraps the button under the words rather
  // than squeezing the words to nothing.
  return <div className="flex min-w-32 flex-1 items-center gap-2 text-sm">{children}</div>
}

/**
 * The panel while its record is read. It shows nothing, so nothing flashes
 * (Tyler, 7 Nov 2026: "remove the loading circle... in the right panel"). A
 * failed reading says so with Try again, and a record that is gone says that,
 * then `onGone` opens another.
 */
export function OpeningRecord({
  title,
  icon,
  noun,
  error,
  onRetry,
  gone,
  onGone,
}: {
  /** The name its row already shows, so the header holds still. */
  title: string
  icon: React.ReactNode
  /** "place", for "Hide the place" and what is said when it is gone. */
  noun: string
  error: string | null | undefined
  onRetry: () => void
  /** It was read and isn't there. */
  gone: boolean
  /** Lets go of a record that is gone, so the list's first row opens. */
  onGone: () => void
}) {
  const leave = React.useEffectEvent(onGone)
  React.useEffect(() => {
    if (!gone) return
    showErrorToast(`That ${noun} is gone.`)
    leave()
  }, [gone, noun])
  return (
    <RecordFrame
      avatar={icon}
      title={title}
      hideLabel={`Hide the ${noun}`}
      body={error ? <ErrorRow message={error} onRetry={onRetry} /> : null}
    />
  )
}

/**
 * The right panel with nothing open: the header naming what will show, then a
 * centred icon and one line. Only a list with no records at all leaves it
 * like this; otherwise the first row opens on arrival.
 */
export function EmptyRecord({
  title,
  icon,
  line,
  loading = false,
  hideLabel,
}: {
  title: string
  icon: React.ReactNode
  line: string
  loading?: boolean
  hideLabel: string
}) {
  const cover = useRightCover()
  return (
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RightPanelCover />
      <div>
        <DashboardCardHeader className={cn("gap-2.5", cover && "border-b-transparent")}>
          <h2 className="font-heading min-w-0 flex-1 truncate text-[0.891rem] leading-snug font-medium">{title}</h2>
          <SidePanelCollapseButton side="right" label={hideLabel} />
        </DashboardCardHeader>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center p-6">
        {/* Nothing to see while a record opens, never a loading circle (Tyler,
            7 Nov 2026: "remove the loading circle... in the right panel"). The
            loading row draws nothing and tells a screen reader it is on its way. */}
        {loading ? <LoadingRow label={`Opening: ${title}`} /> : (
          <div className="grid justify-items-center gap-2 text-center text-sm text-muted-foreground [&_svg]:size-6">
            {icon}
            <p className="max-w-56">{line}</p>
          </div>
        )}
      </div>
    </div>
  )
}

import * as React from "react"
import { EllipsisVerticalIcon, EyeIcon, EyeOffIcon, Loader2Icon, type LucideIcon } from "lucide-react"

import { DropdownAt, DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import { useArrangedHere } from "@/components/shared/table-columns"
import { useDropdownAt } from "@/components/shared/use-dropdown-at"
import { RULER, RULERS, useRowFit } from "@/components/shared/use-row-fit"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { Button } from "@/components/ui/button"
import { PopoverAnchor, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What an action's own view is told about the dropdown it is drawn in. */
export type ActionView = {
  /** Opened from the ⋮'s list, which the back arrow returns to. */
  back: boolean
  onLeave: () => void
  /** Shuts the whole dropdown, once the thing is done. */
  onClose: () => void
}

export type RecordAction = {
  /** What its tick is saved under. Two that never show together, such as Pause and Start again, share one. */
  tick: string
  /** Its whole name, in the ⋮ and to a screen reader. */
  label: string
  /** Its word on the footer button when the whole names don't fit (Tyler, 30 Dec 2026). */
  short?: string
  icon: LucideIcon
  destructive?: boolean
  /** The one the record is mostly opened for. With none, the first that isn't red is. */
  primary?: boolean
  /** Always a button, with no line in the ⋮: Save, or Approve while something waits on an answer. */
  pinned?: boolean
  busy?: boolean
  /** Why it is refused, said when it is clicked. */
  refusal?: string | null
  /** Done straight away, with nothing to ask. */
  act?: () => void
  /** A page outside the app, such as "Open on YouTube": a real link, opened in a new tab. Instead of `act` or `view`. */
  href?: string
  /**
   * What it asks first, or its form. It does the work and holds what is typed
   * itself, because it stays as it was when it opened.
   */
  view?: (dropdown: ActionView) => React.ReactNode
  /** Runs before the view opens, such as a save. False keeps it shut. */
  before?: () => Promise<boolean>
  /** The view's width, when it is a form. */
  width?: string
}

/** A button at its tightest: no more space at its sides than this. */
const SQUEEZED = "min-w-0 gap-1.5 px-2"

/** How the buttons can be drawn, roomiest first. */
const FITS = [
  { name: "whole", icon: true, words: "whole" },
  { name: "whole-words", icon: false, words: "whole" },
  { name: "full", icon: true, words: "short" },
  { name: "words", icon: false, words: "short" },
  { name: "icons", icon: true, words: null },
] as const
/** An icon alone is never narrower than the ⋮, 32px. Past that, buttons leave the row and stay in the ⋮. */
const ICON_AND_GAP = 40
const WITH_WORDS = FITS.slice(0, -1) as { name: string; icon: boolean; words: "whole" | "short" }[]

/**
 * Which buttons an admin has ticked for this kind of record, for the whole
 * site, or the person for themselves in an `ArrangedHereProvider`. `kind` is
 * what they are saved under.
 */
function useFooterTicks(kind: string, defaults: readonly string[]) {
  const runtime = useOptionalShellRuntime()
  const here = useArrangedHere()
  const styling = runtime?.config.styling
  const saved = here
    ? here.arranged.footers[kind]
    : kind === "user"
      ? styling?.adminUserFooterButtons
      : styling?.recordFooterButtons?.[kind]
  const ticked = saved ?? defaults
  const setTick = (tick: string, on: boolean) => {
    const next = on ? [...ticked, tick] : ticked.filter((other) => other !== tick)
    if (here) return here.change((now) => ({ ...now, footers: { ...now.footers, [kind]: next } }))
    if (!runtime) return
    runtime.onConfigChange({
      ...runtime.config,
      styling: {
        ...runtime.config.styling,
        // A person's were saved first, under a name of their own.
        ...(kind === "user"
          ? { adminUserFooterButtons: next }
          : { recordFooterButtons: { ...runtime.config.styling.recordFooterButtons, [kind]: next } }),
      },
    })
  }
  return { ticked, setTick }
}

/**
 * Does an action from its own button: at once, or by hanging what it asks from
 * that button. `asking` is drawn beside the row.
 */
function useActionButtons() {
  const { shown, show, viewRef } = useDropdownAt<RecordAction>()
  const [preparing, setPreparing] = React.useState<string | null>(null)
  const start = async (action: RecordAction, button: HTMLElement) => {
    if (preparing) return
    if (action.refusal) return showErrorToast(action.refusal)
    if (action.href) return
    if (action.act) return action.act()
    if (action.before) {
      setPreparing(action.tick)
      const ready = await action.before().finally(() => setPreparing(null))
      if (!ready) return
    }
    show(action, button)
  }
  const asking = shown?.what.view ? (
    <DropdownAt
      key={shown.nth}
      spot={shown.spot}
      viewRef={viewRef}
      label={shown.what.label}
      width={shown.what.width}
      onClose={shown.close}
    >
      {shown.what.view({ back: false, onLeave: shown.close, onClose: shown.close })}
    </DropdownAt>
  ) : null
  return { start, preparing, asking }
}

/**
 * An open record's footer (Tyler, 30 Dec 2026: "Move the 3 dot and its action
 * buttons to th bottom footer here", then "the 3 dot dropdown to the right.
 * Add a checkbox beside each item in the 3 dot dropdown to show or hide the
 * button in the footer"; the same day for every dashboard: "make the same
 * changes to all the dashboards").
 *
 * - **The ⋮** is last, at the right (`RecordActionsMenu`).
 * - **The buttons ticked** come before it, for every admin of the site or the
 *   one person (`ArrangedHereProvider`), on one row that fills the footer and never becomes two ("dont make the footer have
 *   more than one row", "squuze the button and if theres no more to squuze then
 *   show text and then icons"). An icon with no word says its name when it is
 *   pointed at.
 */
export function RecordFooter({
  kind,
  defaults,
  label,
  actions,
}: {
  /** What this kind of record's ticks are saved under, such as "contact". Never renamed. */
  kind: string
  /** The ticks before anybody changes them. */
  defaults: readonly string[]
  /** The ⋮'s name: "More for this person". */
  label: string
  actions: RecordAction[]
}) {
  const { ticked, setTick } = useFooterTicks(kind, defaults)
  const { start, preparing, asking } = useActionButtons()
  const buttons = actions.filter((action) => action.pinned || ticked.includes(action.tick))
  const listed = actions.filter((action) => !action.pinned)
  const main = buttons.find((action) => action.primary) ?? buttons.find((action) => !action.destructive)
  const { rowRef, rulersRef, fit: index } = useRowFit(
    buttons.map((action) => `${action.label}/${action.short ?? ""}`).join("|") + listed.length
  )
  const fit = FITS[Math.min(index, FITS.length - 1)]
  // The last ones go first. Save, Send and the main button never go.
  const canGo = buttons.filter((action) => !action.pinned && action !== main)
  const gone = canGo.slice(canGo.length - Math.max(0, index - WITH_WORDS.length))
  const drawn = buttons.filter((action) => !gone.includes(action))
  const wordOf = (action: RecordAction, words: "whole" | "short") =>
    words === "whole" ? action.label : (action.short ?? action.label)

  if (!buttons.length && !listed.length) return null
  return (
    <>
      <RecordActionsMenu
        label={label}
        actions={listed}
        ticked={ticked}
        onTick={setTick}
        anchor={(trigger) => (
          <div ref={rowRef} data-record-footer={fit.name} className="relative w-full">
            <div className="flex justify-end gap-2">
              {drawn.map((action) => {
                const waiting = action.busy || preparing === action.tick
                const Icon = waiting ? Loader2Icon : action.icon
                // Refused, it stays a button, which says why.
                const href = action.refusal || waiting ? undefined : action.href
                const face = (
                  <>
                    {/* With words alone there is no room for a spinner: the button only fades. */}
                    {fit.icon ? <Icon className={cn("size-4", waiting && "animate-spin")} /> : null}
                    {fit.words ? wordOf(action, fit.words) : null}
                  </>
                )
                const button = (
                  <Button
                    key={action.tick}
                    type={href ? undefined : "button"}
                    asChild={href !== undefined}
                    variant={action === main ? "default" : "outline"}
                    disabled={waiting}
                    aria-label={action.label}
                    className={cn(
                      SQUEEZED,
                      fit.words ? "flex-auto" : "flex-1 px-0",
                      action.destructive && "text-destructive hover:text-destructive"
                    )}
                    // The second click of a double-click lands on a button that may
                    // have just changed what it does, as Take off the list does.
                    onClick={(event) => {
                      if (event.detail < 2) void start(action, event.currentTarget)
                    }}
                  >
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {face}
                      </a>
                    ) : (
                      face
                    )}
                  </Button>
                )
                if (fit.words) return button
                return (
                  <Tooltip key={action.tick}>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent>{action.label}</TooltipContent>
                  </Tooltip>
                )
              })}
              {trigger}
            </div>
            <div ref={rulersRef} aria-hidden inert className={RULERS}>
              {WITH_WORDS.map((ruled) => (
                <div key={ruled.name} className={cn(RULER, "gap-2")}>
                  {buttons.map((action) => (
                    <Button key={action.tick} type="button" variant="outline" tabIndex={-1} className={SQUEEZED}>
                      {ruled.icon ? <action.icon className="size-4" /> : null}
                      {wordOf(action, ruled.words)}
                    </Button>
                  ))}
                  {trigger ? <span className="size-8 shrink-0" /> : null}
                </div>
              ))}
              {/* Icons alone: all of them, then one fewer each time. */}
              {canGo.map((action, left) => (
                <div
                  key={action.tick}
                  className={RULER}
                  style={{ width: (buttons.length - left) * ICON_AND_GAP + (trigger ? 32 : -8) }}
                />
              ))}
            </div>
          </div>
        )}
      />
      {asking}
    </>
  )
}

/**
 * The ⋮ at the end of a record's footer: everything that can be done to it. A
 * click on a name does it, asking first inside the same dropdown; its eye shows
 * or hides the button for every admin and changes nothing else (Tyler, 31 Dec
 * 2026: "Replace checkbox with eye icon to hide and unhide"). It opens above the whole
 * footer, never beside it (Tyler, 30 Dec 2026: "the dropdown should be on top,
 * not to the side"), so the buttons being ticked stay in view under it.
 */
function RecordActionsMenu({
  label,
  actions,
  ticked,
  onTick,
  anchor,
}: {
  label: string
  actions: RecordAction[]
  ticked: readonly string[]
  onTick: (tick: string, on: boolean) => void
  /** Draws the row it opens above, given the ⋮ to put at its end. Null when there is nothing to list. */
  anchor: (trigger: React.ReactNode) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  const [asking, setAsking] = React.useState<RecordAction | null>(null)
  const [preparing, setPreparing] = React.useState<string | null>(null)
  const listRef = React.useRef<HTMLDivElement>(null)
  const close = () => {
    setOpen(false)
    setAsking(null)
  }
  // Going back puts the keyboard on the row the view came from.
  const cameFrom = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (asking) cameFrom.current = asking.tick
    else if (cameFrom.current) {
      listRef.current?.querySelector<HTMLElement>(`[data-action="${cameFrom.current}"]`)?.focus()
      cameFrom.current = null
    }
  }, [asking])
  const start = async (action: RecordAction) => {
    if (preparing) return
    // Refused, or done with nothing to ask: the dropdown has no more to say.
    if (action.refusal || action.act) {
      close()
      if (action.refusal) showErrorToast(action.refusal)
      else action.act?.()
      return
    }
    if (action.before) {
      setPreparing(action.tick)
      const ready = await action.before().finally(() => setPreparing(null))
      if (!ready) return
    }
    setAsking(action)
  }

  return (
    <DropdownViews
      open={open}
      onOpenChange={(next) => {
        if (!next) setAsking(null)
        setOpen(next)
      }}
    >
      <PopoverAnchor asChild>
        {anchor(
          actions.length ? (
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={label}
                className={cn("shrink-0", open && "bg-muted")}
              >
                <EllipsisVerticalIcon className="size-4" />
              </Button>
            </PopoverTrigger>
          ) : null
        )}
      </PopoverAnchor>
      <DropdownViewsContent
        // Narrower than the shell's other dropdowns, with its rows close and no
        // line over Delete (Tyler, 30 Dec 2026: "remove the border here", "make
        // the rows closer together and reduce the wdith", then "resize footer
        // dropdown by 15%").
        style={{ width: asking?.width ?? "13.6rem" }}
        side="top"
        align="end"
        sideOffset={8}
        aria-label={label}
        // An action can open a form of its own elsewhere, such as New category
        // under this one. Its box has the keyboard by now, and taking that
        // back for the ⋮ would shut it.
        onCloseAutoFocus={(event) => {
          if (document.activeElement instanceof HTMLInputElement) event.preventDefault()
        }}
      >
        {asking?.view ? (
          asking.view({ back: true, onLeave: () => setAsking(null), onClose: close })
        ) : (
          <div ref={listRef} className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto p-1">
            {actions.map((action) => {
              const waiting = action.busy || preparing === action.tick
              const Icon = waiting ? Loader2Icon : action.icon
              const shows = ticked.includes(action.tick)
              const href = action.refusal || waiting ? undefined : action.href
              const rowClassName = cn(
                "flex min-h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md pl-1.5 text-left text-sm disabled:opacity-60",
                action.destructive && "text-destructive",
                focusRingInset
              )
              const face = (
                <>
                  <Icon className={cn("size-4 shrink-0", waiting && "animate-spin")} />
                  {/* A name too long for one line takes two, never cut and never over the eye. */}
                  <span className="min-w-0 py-1 leading-tight">{action.label}</span>
                </>
              )
              return (
                <div key={action.tick} className="flex items-center rounded-md hover:bg-muted">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" data-action={action.tick} className={rowClassName} onClick={close}>
                      {face}
                    </a>
                  ) : (
                    <button
                      type="button"
                      data-action={action.tick}
                      disabled={waiting}
                      className={rowClassName}
                      onClick={() => void start(action)}
                    >
                      {face}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={shows ? `Hide ${action.label} from the footer` : `Show ${action.label} in the footer`}
                    className={cn(
                      "grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:text-foreground [&_svg]:size-4",
                      shows ? "text-foreground/75" : "text-muted-foreground/60",
                      focusRingInset
                    )}
                    onClick={() => onTick(action.tick, !shows)}
                  >
                    {shows ? <EyeIcon /> : <EyeOffIcon />}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </DropdownViewsContent>
    </DropdownViews>
  )
}

import * as React from "react"
import {
  BookmarkIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeOffIcon,
  FoldHorizontalIcon,
  LightbulbIcon,
  MailOpenIcon,
  MapPinPlusIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  UnfoldHorizontalIcon,
  WandSparklesIcon,
} from "lucide-react"

import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { FROM_HEADER, MenuButtonCover, type NewActivity } from "@/components/travel/new-activity"
import { foldAllLabel } from "@/components/travel/use-board-layout"
import { useDateFirst } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { setBrowserChoice } from "@/lib/travel/browser-choice"
import { DATE_FIRST_KEY } from "@/lib/travel/panel-keys"

/**
 * "+ Add" at the end of the header (Tyler, 3 Nov 2026: "Rename the "new
 * activity" button to "+ Add" clicking on this opens a dropdown to give me 3
 * options: New activity, Paste a booking, Add to calender"). New activity
 * opens the New activity dropdown in the same place; the others open their
 * windows. Paste Maps links, Saved places, Draft a plan, Fill every gap and
 * Suggest Ideas (Travel features parts 6 and 7, Travel features 4 part 10,
 * Travel features 3 part 9) sit after New activity, as the other ways to add
 * places. Saved places is here as well as on the Ideas column, so hiding
 * Ideas doesn't hide it (Travel polish 4, part 12). New activity starts on
 * the day the Day or Map tab shows (Travel polish 6, part 2), elsewhere on
 * today's day during the trip, otherwise on Day 1 (Travel polish 4, part 3).
 * In a narrow panel the button is the + alone.
 */
export function AddMenu({
  newActivity,
  startDay,
  onLinks,
  onSaved,
  onDraft,
  onGaps,
  onIdeas,
  onPaste,
  onCalendar,
}: {
  newActivity: NewActivity
  /** The day New activity opens on; null is Ideas. */
  startDay: number | null
  onLinks: () => void
  onSaved: () => void
  onDraft: () => void
  onGaps: () => void
  onIdeas: () => void
  onPaste: () => void
  onCalendar: () => void
}) {
  const [open, setOpen] = React.useState(false)
  // Set while New activity takes over, so focus stays in its Name field rather than going back to "+ Add".
  const handingOff = React.useRef(false)
  return (
    <div className="relative ml-1">
      <FoldingMenu
        label="Add"
        fit
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          if (handingOff.current) event.preventDefault()
          handingOff.current = false
        }}
        trigger={
          <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="Add">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:hidden">Add</span>
          </Button>
        }
      >
        <MenuAction
          icon={<PlusIcon className="size-4" />}
          onClick={() => {
            handingOff.current = true
            setOpen(false)
            newActivity.open(FROM_HEADER, startDay)
          }}
        >
          New activity
        </MenuAction>
        <MenuAction
          icon={<MapPinPlusIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onLinks()
          }}
        >
          Paste Maps links
        </MenuAction>
        <MenuAction
          icon={<BookmarkIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onSaved()
          }}
        >
          Saved places
        </MenuAction>
        <MenuAction
          icon={<SparklesIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onDraft()
          }}
        >
          Draft a plan
        </MenuAction>
        <MenuAction
          icon={<WandSparklesIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onGaps()
          }}
        >
          Fill every gap
        </MenuAction>
        <MenuAction
          icon={<LightbulbIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onIdeas()
          }}
        >
          Suggest Ideas
        </MenuAction>
        <MenuAction
          icon={<MailOpenIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onPaste()
          }}
        >
          Paste a booking
        </MenuAction>
        <MenuAction
          icon={<CalendarPlusIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onCalendar()
          }}
        >
          Add to calendar
        </MenuAction>
      </FoldingMenu>
      {/* The New activity dropdown hangs from "+ Add" too. */}
      {newActivity(FROM_HEADER, startDay, <MenuButtonCover />)}
    </div>
  )
}

/**
 * The ⋮ at the end of the header, after "+ Add" (Tyler, 6 Nov 2026: "The 3
 * dots icon is supposed to be here"). It took the place of the More dropdown
 * (Tyler, 3 Nov 2026: "Replace the "More" dropdown with a 3 vertical dot").
 * It holds the bin, and Hide past days and Hide times (Travel features 9,
 * part 1) on the Board and the List. With past days hidden it says how many.
 * Fold all days is first, on the Board (Tyler, 27 Dec 2026: "repalce it witha
 * fold all here"). Search and Mass select were in it from 6 to 16 Nov 2026 and
 * are buttons in the header again (Tyler: "move the mass select and search
 * outside").
 */
export function ScheduleMenu({
  binCount,
  onBin,
  timesHidden,
  onTimesHidden,
  pastHidden,
  pastDays,
  onPastHidden,
  allFolded,
  onFoldAll,
  dated,
}: {
  binCount: number
  onBin?: () => void
  timesHidden: boolean
  onTimesHidden?: (hidden: boolean) => void
  pastHidden: boolean
  /** How many days are hidden for having passed. */
  pastDays: number
  onPastHidden?: (hidden: boolean) => void
  allFolded: boolean
  onFoldAll?: () => void
  dated: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const dateFirst = useDateFirst()
  if (!onBin && !onPastHidden && !onTimesHidden && !onFoldAll && !dated) return null
  return (
    <Tooltip>
        <FoldingMenu
          label="More for this trip"
          align="end"
          fit
          open={open}
          onOpenChange={setOpen}
          trigger={
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="More for this trip" className="size-8">
                <EllipsisVerticalIcon className="size-4" />
              </Button>
            </TooltipTrigger>
          }
        >
          {onFoldAll ? (
            <MenuAction
              icon={allFolded ? <UnfoldHorizontalIcon className="size-4" /> : <FoldHorizontalIcon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onFoldAll()
              }}
            >
              {foldAllLabel(allFolded)}
            </MenuAction>
          ) : null}
          {onTimesHidden ? (
            <MenuAction
              icon={<ClockIcon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onTimesHidden(!timesHidden)
              }}
            >
              {timesHidden ? "Show times" : "Hide times"}
            </MenuAction>
          ) : null}
          {onPastHidden ? (
            <MenuAction
              icon={pastHidden ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onPastHidden(!pastHidden)
              }}
            >
              {/* None are hidden on the trip's first day, so there is no number to say. */}
              {!pastHidden ? "Hide past days" : pastDays ? `Show ${pastDays} past ${pastDays === 1 ? "day" : "days"}` : "Show past days"}
            </MenuAction>
          ) : null}
          {/* Travel features 9, part 101. Every list of days follows it, on every tab. */}
          {dated ? (
            <MenuAction
              icon={<CalendarIcon className="size-4" />}
              onClick={() => {
                setOpen(false)
                setBrowserChoice(DATE_FIRST_KEY, dateFirst ? "off" : "on")
              }}
            >
              Date first
              {dateFirst ? <CheckIcon className="ml-auto size-4" aria-label="On" /> : null}
            </MenuAction>
          ) : null}
          {onBin ? (
            <MenuAction
              icon={<Trash2Icon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onBin()
              }}
            >
              Bin{binCount ? ` (${binCount})` : ""}
            </MenuAction>
          ) : null}
        </FoldingMenu>
        <TooltipContent>More for this trip</TooltipContent>
      </Tooltip>
  )
}

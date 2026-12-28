import { ChevronsDownUpIcon, FoldHorizontalIcon, ListCollapseIcon, RepeatIcon, Settings2Icon, UnfoldHorizontalIcon } from "lucide-react"

import { foldAllLabel } from "@/components/travel/use-board-layout"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { setBrowserChoice } from "@/lib/travel/browser-choice"
import { CARD_PART_LABEL, CARD_PARTS, type CardPart } from "@/lib/travel/card-parts"
import { HIDDEN_CARD_PARTS_KEY } from "@/lib/travel/panel-keys"
import { usePhone } from "@/lib/travel/use-phone"

/**
 * Compact cards and Fold all days, floating at the board's bottom right
 * (Tyler, 3 Nov 2026: "Move the 2 fold icons to the bottom right of the
 * canvas"), out of the header's way, with what the cards show (Travel features
 * 9, part 99), which Compact cards leaves off by itself. Between them is the
 * button that folds every Morning, Afternoon, Evening and Night except the one
 * it is now (Tyler, 28 Dec 2026: "collapse all time toggles except for the
 * currant one"). A phone shows one day at a time and never folds it, so Fold
 * all days isn't there.
 */
export function BoardCorner({
  compact,
  onCompact,
  hiddenParts,
  allFolded,
  onFoldAll,
  slimRepeats,
  onSlimRepeats,
  tripIsOn,
  timesFolded,
  onFoldTimes,
}: {
  compact: boolean
  onCompact: () => void
  hiddenParts: ReadonlySet<CardPart>
  allFolded: boolean
  onFoldAll: () => void
  slimRepeats: boolean
  /** Left off on a trip with no repeats. */
  onSlimRepeats?: () => void
  /** Today is one of its days, so one part of it stays open. */
  tripIsOn: boolean
  /** Every part of every day is folded already, but for that one. */
  timesFolded: boolean
  /** Left off while no day lists its times, since only those have parts to fold. */
  onFoldTimes?: () => void
}) {
  const phone = usePhone()
  const compactLabel = compact ? "Show full cards" : "Compact cards: one line each"
  const foldLabel = foldAllLabel(allFolded)
  const timesLabel = timesFolded ? "Unfold all times" : tripIsOn ? "Fold all times except now" : "Fold all times"
  return (
    <div className="absolute right-4 bottom-4 z-10 flex items-center gap-1 rounded-lg border bg-card p-1 shadow-sm">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={compact ? "secondary" : "ghost"}
            size="icon"
            aria-pressed={compact}
            aria-label="Compact cards"
            onClick={onCompact}
          >
            <ChevronsDownUpIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{compactLabel}</TooltipContent>
      </Tooltip>
      {compact ? null : <CardPartsMenu hidden={hiddenParts} />}
      {/* Travel features 9, part 21. Compact cards already has every card on one line. */}
      {onSlimRepeats && !compact ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={slimRepeats ? "secondary" : "ghost"}
              size="icon"
              aria-pressed={slimRepeats}
              aria-label="Slim repeats"
              onClick={onSlimRepeats}
            >
              <RepeatIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{slimRepeats ? "Show repeats in full" : "Slim repeats: one line each"}</TooltipContent>
        </Tooltip>
      ) : null}
      {onFoldTimes ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={timesFolded ? "secondary" : "ghost"}
              size="icon"
              aria-pressed={timesFolded}
              aria-label={timesLabel}
              onClick={onFoldTimes}
            >
              <ListCollapseIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{timesLabel}</TooltipContent>
        </Tooltip>
      ) : null}
      {phone ? null : <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={allFolded ? "secondary" : "ghost"}
            size="icon"
            aria-pressed={allFolded}
            aria-label={foldLabel}
            onClick={onFoldAll}
          >
            {allFolded ? <UnfoldHorizontalIcon className="size-4" /> : <FoldHorizontalIcon className="size-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{foldLabel}</TooltipContent>
      </Tooltip>}
    </div>
  )
}

/** Picture, Place, Cost, Stars and Google's rating, each on the Board's cards or not, on every trip in this browser (Travel features 9, part 99). */
function CardPartsMenu({ hidden }: { hidden: ReadonlySet<CardPart> }) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="What cards show">
              <Settings2Icon className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>What cards show</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-44">
        {CARD_PARTS.map((part) => (
          <DropdownMenuCheckboxItem
            key={part}
            checked={!hidden.has(part)}
            // It stays open, for ticking more than one.
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(shown) =>
              setBrowserChoice(HIDDEN_CARD_PARTS_KEY, CARD_PARTS.filter((each) => (each === part ? !shown : hidden.has(each))).join())
            }
          >
            {CARD_PART_LABEL[part]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

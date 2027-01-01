import { ChevronsDownUpIcon, FoldHorizontalIcon, Settings2Icon, UnfoldHorizontalIcon } from "lucide-react"

import { CARD_PARTS, useCardLook, type CardPart } from "@/components/fitness/board/board-layout"
import { IconButton } from "@/components/fitness/icon-button"
import { usePhone } from "@/components/fitness/use-browser-layout"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

/** Compact cards, what the cards show and Fold all days, at the Board's bottom right. A phone folds no days. */
export function BoardCorner({ allFolded, onFoldAll }: { allFolded: boolean; onFoldAll: () => void }) {
  const look = useCardLook()
  const phone = usePhone()
  return (
    <div className="absolute right-4 bottom-4 z-10 flex items-center gap-1 rounded-lg border bg-card p-1 shadow-sm">
      <IconButton
        label="Compact cards"
        tip={look.compact ? "Show full cards" : "Compact cards: one line each"}
        variant={look.compact ? "secondary" : "ghost"}
        aria-pressed={look.compact}
        onClick={look.toggleCompact}
      >
        <ChevronsDownUpIcon />
      </IconButton>
      {look.compact ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="What cards show">
              <Settings2Icon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            {(Object.keys(CARD_PARTS) as CardPart[]).map((part) => (
              <DropdownMenuCheckboxItem
                key={part}
                checked={!look.isHidden(part)}
                // It stays open, for ticking more than one.
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => look.togglePart(part)}
              >
                {CARD_PARTS[part]}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {phone ? null : (
        <IconButton
          label={allFolded ? "Unfold all days" : "Fold all days"}
          variant={allFolded ? "secondary" : "ghost"}
          aria-pressed={allFolded}
          onClick={onFoldAll}
        >
          {allFolded ? <UnfoldHorizontalIcon /> : <FoldHorizontalIcon />}
        </IconButton>
      )}
    </div>
  )
}

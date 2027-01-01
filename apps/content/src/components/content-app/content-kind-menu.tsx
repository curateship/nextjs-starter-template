import * as React from "react"
import {
  ArchiveIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CloudUploadIcon,
  FilmIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  LayersIcon,
  PencilLineIcon,
  SmartphoneIcon,
  UploadIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ContentKind } from "@/lib/archive/items"
import type { VideoListKind } from "@/lib/content-app/editors"
import { CONTENT_STATUS_LABELS, type ContentStatus } from "@/lib/video/project-videos"
import { cn } from "@/lib/utils"

/**
 * Content's two dropdowns, after the search icon (Tyler, 27 Nov 2026: "remove
 * the all items and videos dropdown and rename every kind to "All content"",
 * then "There should be another drop down for "Status" and move draft there,
 * we also need Published"):
 *
 * - **What kind** (`ContentKindMenu`): All content, Videos, Shorts (the
 *   tall videos, Tyler, 5 Dec 2026: "create a new filter for shorts"),
 *   Carousels, Images.
 * - **Status** (`StatusMenu`): All statuses, Draft, Exported,
 *   Posted and Archived, the status every row says, worked out from exports
 *   and posts but for Archived, set by hand (content-status.md; Tyler, 9 Dec 2026: "one unified status in the video
 *   editor and the content dashboard"). Left out for a guest from Project,
 *   who has no drafts.
 *
 * Each choice has an icon. In a header narrower than 768px, as on a phone, the
 * button shows the icon alone: both dropdowns' words start with "All", so cut
 * short they read "A…" and "A…" and can't be told apart.
 */
export function ContentKindMenu({ value, onPick }: { value: "all" | ContentKind; onPick: (next: "all" | ContentKind) => void }) {
  return (
    <IconChoiceMenu
      wide
      label="Which content"
      value={value}
      onPick={onPick}
      choices={[
        { value: "all", label: "All content", icon: LayersIcon },
        { value: "video", label: "Videos", icon: FilmIcon },
        { value: "short", label: "Shorts", icon: SmartphoneIcon },
        { value: "carousel", label: "Carousels", icon: GalleryHorizontalIcon },
        { value: "picture", label: "Images", icon: ImageIcon },
      ]}
    />
  )
}

/** What kind on the Video editor's list, which holds videos alone (editors-block.md): All videos, Videos, Shorts. */
export function VideoKindMenu({ value, onPick }: { value: "all" | VideoListKind; onPick: (next: "all" | VideoListKind) => void }) {
  return (
    <IconChoiceMenu
      wide
      label="Which videos"
      value={value}
      onPick={onPick}
      choices={[
        { value: "all", label: "All videos", icon: LayersIcon },
        { value: "video", label: "Videos", icon: FilmIcon },
        { value: "short", label: "Shorts", icon: SmartphoneIcon },
      ]}
    />
  )
}

const STATUS_ICONS: Record<ContentStatus, ChoiceIcon> = {
  draft: PencilLineIcon,
  exported: UploadIcon,
  uploaded: CloudUploadIcon,
  posted: CircleCheckIcon,
  archived: ArchiveIcon,
}

/** All statuses, then each of `statuses`: Content's five, or the Video editor's list's four, which has no uploads. */
export function StatusMenu<Status extends ContentStatus>({
  statuses,
  value,
  onPick,
}: {
  statuses: readonly Status[]
  value: "all" | Status
  onPick: (next: "all" | Status) => void
}) {
  return (
    <IconChoiceMenu
      wide
      label="Which status"
      value={value}
      onPick={onPick}
      choices={[
        { value: "all", label: "All statuses", icon: CircleDashedIcon },
        ...statuses.map((status) => ({ value: status, label: CONTENT_STATUS_LABELS[status], icon: STATUS_ICONS[status] })),
      ]}
    />
  )
}

/** A choice's icon: lucide's, or a network's real logo (`NETWORK_ICONS`). */
export type ChoiceIcon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>

/** How wide the header is when a dropdown's words show. Below it the button is its icon, never narrower. */
const WORDS_FROM = {
  xl: { button: "@max-xl:shrink-0 @xl:min-w-20", words: "@max-xl:sr-only", extras: "@max-xl:hidden" },
  "3xl": { button: "@max-3xl:shrink-0 @3xl:min-w-24", words: "@max-3xl:sr-only", extras: "@max-3xl:hidden" },
  "7xl": { button: "@max-7xl:shrink-0 @7xl:min-w-24", words: "@max-7xl:sr-only", extras: "@max-7xl:hidden" },
}

/**
 * The shell's `ViewMenu`, drawn the same way, with an icon for each choice and
 * a count when the choice has one. A ghost button, so the list header gives it
 * the outline every header button has. Its word cuts short with "…" before the
 * header is pushed past its edge; under 768px it is the icon alone. Research's
 * lists use it too, whose "Found videos" read "F…" on a phone.
 *
 * While it is the icon alone, pointing at it names the choice in the shared
 * tooltip. With its words showing there is no tooltip, which would only say
 * them again.
 */
export function IconChoiceMenu<Value extends string>({
  label,
  value,
  onPick,
  choices,
  wordsAlone = false,
  wide = false,
  named = false,
}: {
  label: string
  value: Value
  onPick: (next: Value) => void
  choices: Array<{ value: Value; label: string; icon: ChoiceIcon; count?: number }>
  /** The dropdown that says which page this is: on a phone its words show too, with New and the ⋮ beside it. */
  named?: boolean
  /**
   * A dropdown whose icon says no more than its word, such as a tally's tabs and its time: the words show from
   * a 576px header, where the others wait for 768px, and take the icon's place, so the icon never spends the
   * room the words need. Under 576px, as on a phone, it is the icon alone like the rest.
   */
  wordsAlone?: boolean
  /**
   * One of several dropdowns in a header, such as a tally's four: the icon alone until a 1280px header, where
   * every one's words fit. Below it they read "All ...", "Long..." and "Most ..." (Tyler, 19 Dec 2026, picking
   * "Channel dropdowns").
   */
  wide?: boolean
}) {
  const shown = choices.find((choice) => choice.value === value) ?? choices[0]
  const Icon = shown.icon
  const room = WORDS_FROM[wide ? "7xl" : wordsAlone ? "xl" : "3xl"]
  const words = React.useRef<HTMLSpanElement | null>(null)
  const [tipOpen, setTipOpen] = React.useState(false)
  // Hidden words are 1px wide (`sr-only`); words showing, even cut short, are wider.
  const wordsHidden = () => (words.current?.getBoundingClientRect().width ?? 0) <= 1
  return (
    // Down to its icon, never below it: on a phone the button was squeezed to 31px of its 44 and the arrow
    // was cut (polish batch 15).
    <span className={cn("flex min-w-0 shrink", room.button)}>
      <DropdownMenu>
        <Tooltip open={tipOpen} onOpenChange={(next) => setTipOpen(next && wordsHidden())}>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" aria-label={`${label}: ${shown.label}`} className="min-w-0 shrink gap-1.5 overflow-hidden">
                <Icon className={cn("size-4 shrink-0 text-muted-foreground", wordsAlone && !wide && "@xl:hidden")} aria-hidden />
                <span ref={words} className={cn("min-w-0 truncate", room.words, named && "max-sm:not-sr-only! max-sm:truncate!")}>
                  {shown.label}
                </span>
                {shown.count !== undefined ? (
                  <span className={cn("text-muted-foreground tabular-nums", room.extras)}>
                    {shown.count.toLocaleString()}
                  </span>
                ) : null}
                {/* On a phone the icon alone, as Filter's is: with the arrow too, a project's Content header
                    ran past the screen at 390 (polish batch 15). */}
                <ChevronDownIcon
                  className={cn("size-4 shrink-0 text-muted-foreground", room.extras, named && "max-sm:block!")}
                  aria-hidden
                />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{shown.label}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="max-h-[min(60vh,24rem)] min-w-48">
          {choices.map((choice) => {
            const ChoiceIcon = choice.icon
            return (
              <DropdownMenuItem key={choice.value} onSelect={() => onPick(choice.value)}>
                <ChoiceIcon className="size-4 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                {choice.count !== undefined ? (
                  <span className="text-xs text-muted-foreground tabular-nums">{choice.count.toLocaleString()}</span>
                ) : null}
                <CheckIcon className={choice.value === value ? "size-4" : "size-4 opacity-0"} aria-hidden />
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}

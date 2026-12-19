/**
 * The boxes of a draft post's panel on X, LinkedIn and Medium. The panel can be as narrow as 175 pixels, so every
 * column shrinks to it, and a dropdown's words go on to a second line rather than being cut.
 */
export const DRAFT_PANEL_FIELDS =
  "grid grid-cols-[minmax(0,1fr)] gap-6 p-4 [&_.grid]:grid-cols-[minmax(0,1fr)] [&_[data-slot=select-trigger]]:h-auto [&_[data-slot=select-trigger]]:min-h-8 [&_[data-slot=select-trigger]]:max-w-full [&_[data-slot=select-trigger]]:py-1 [&_[data-slot=select-trigger]]:text-left [&_[data-slot=select-trigger]]:whitespace-normal [&_[data-slot=select-value]]:line-clamp-none"

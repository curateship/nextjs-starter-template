/**
 * The look of every ⋮ menu made of a `DropdownMenu`, so it matches the ones
 * made of `FoldingMenu`: 8px around the rows, rows 32px tall with 13px words,
 * and lines that run edge to edge. Put it on the `DropdownMenuContent`; it
 * styles the rows and lines inside, whichever way each one is drawn. The list
 * that drops from a row in a ⋮ (`PickMenuRow`) wears it too, so the two sit
 * together in one size. Selects and other dropdowns keep their own look.
 */
export const dotsMenuLook =
  "p-2 [&_[data-slot=dropdown-menu-item]]:min-h-8 [&_[data-slot=dropdown-menu-item]]:px-2.5 [&_[data-slot=dropdown-menu-item]]:text-[13px] [&_[data-slot=dropdown-menu-separator]]:-mx-2"

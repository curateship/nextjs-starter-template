/**
 * The one look of every dropdown (Tyler, 30 Dec 2026: "Why is all the drop
 * down uses slightly different padding? shouldnt they all share the same
 * dropdown?"), taken from the picture they sent of a list to pick from.
 *
 * - **A list:** rows 28px tall with 14px words, 6px inside each row and 4px
 *   round them all. `DropdownMenu` and `Select` are drawn this way already,
 *   so give their content a width and nothing else.
 * - **A box of fields:** 12px on every side, which `PopoverContent` has unless
 *   it is told otherwise.
 *
 * A row made by hand wears `dropdownRow`, and one made of a ghost `Button`
 * wears `dropdownAction`.
 */
export const dropdownRow =
  "flex min-h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-accent [&_svg]:shrink-0"

export const dropdownAction = "h-7 w-full justify-start gap-1.5 px-1.5 text-sm font-normal [&_svg]:size-4"

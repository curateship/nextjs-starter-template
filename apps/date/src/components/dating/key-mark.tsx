import { cn } from "@/lib/utils"

/**
 * A button's key, drawn after its word: P on Pass, L on Like, and the two
 * keys that send a reply (task "features/08-dashboard-polish", parts 13 and
 * 29). It takes the button's own colour, so it reads on a dark button and a
 * light one, and is left out on a screen with no pointer, which has no keys.
 */
export function KeyMark({ children, className }: { children: string; className?: string }) {
  return (
    <kbd
      aria-hidden
      className={cn("rounded border border-current/25 px-1 font-sans text-[0.6875rem] leading-4 font-medium opacity-70 [@media(hover:none)]:hidden", className)}
    >
      {children}
    </kbd>
  )
}

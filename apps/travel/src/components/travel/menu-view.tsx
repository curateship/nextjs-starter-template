import * as React from "react"
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react"

import { MenuAction } from "@/components/shared/folding-menu"

/**
 * A menu row that opens a view of its own in the same menu (Travel features 9,
 * part 5; Tyler, 27 Dec 2026: "make it that it opens its own view with a back
 * button"). `useMenuViews` holds which one shows.
 */
export function MenuStep({ view, icon, onClick, children }: { view: string; icon: React.ReactNode; onClick: () => void; children: React.ReactNode }) {
  return (
    <div data-menu-step={view}>
      <MenuAction icon={icon} onClick={onClick}>
        {children}
        <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden />
      </MenuAction>
    </div>
  )
}

/** The view a row opened: its name with a back arrow, which stays on top as a long list scrolls. Escape goes back too. */
export function MenuView({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  const top = React.useRef<HTMLDivElement>(null)
  const goBack = React.useRef(onBack)
  React.useEffect(() => {
    goBack.current = onBack
  }, [onBack])
  React.useEffect(() => {
    // The row that had the keyboard is gone. A list of days has a box to type in, which takes it from here (`day-finder.tsx`).
    top.current?.querySelector("button")?.focus({ preventScroll: true })
    // Heard before the menu, which would close on it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[data-slot="select-content"]')) return
      event.preventDefault()
      event.stopPropagation()
      goBack.current()
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])
  return (
    <>
      <div ref={top} className="sticky top-0 z-10 -mx-2 -mt-2 mb-1 border-b bg-popover p-2 [&_button]:font-medium">
        <MenuAction icon={<ArrowLeftIcon className="size-4" />} onClick={onBack}>
          {title}
        </MenuAction>
      </div>
      {children}
    </>
  )
}

/** Where a dropdown can hang from: something on the screen, or a point on it. */
type ClickSpot = Element | { x: number; y: number }

const CLICKABLE =
  "button, a, input, label, [role=button], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option]"
const FLOATING = "[data-radix-popper-content-wrapper] > *"

/** What was clicked last, then the button of the menu it was in, and so on out. */
let chain: { element: Element; rect: DOMRect }[] = []
/** Null until something is clicked, as when an address opens a form by itself. */
let point: { x: number; y: number } | null = null

/** The button a floating menu or box dropped from. */
function openerOf(floating: Element): Element | null {
  const named = floating.getAttribute("aria-labelledby")
  const opener = named ? document.getElementById(named) : null
  if (opener) return opener
  return floating.id
    ? ([...document.querySelectorAll("[aria-controls]")].find(
        (button) => button.getAttribute("aria-controls") === floating.id
      ) ?? null)
    : null
}

function middle() {
  return { x: window.innerWidth / 2, y: window.innerHeight / 4 }
}

function remember(target: EventTarget | null) {
  chain = []
  if (!(target instanceof Element)) return
  let element: Element | null = target.closest(CLICKABLE)
  let inside: Element = target
  while (true) {
    if (element) chain.push({ element, rect: element.getBoundingClientRect() })
    const floating: Element | null = inside.closest(FLOATING)
    if (!floating) return
    element = openerOf(floating)
    if (!element || chain.some((one) => one.element === element)) return
    inside = element
  }
}

// Read as the mouse or the key goes down: by the time a question opens, the
// menu its row was in can be gone.
if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (event) => {
      point = { x: event.clientX, y: event.clientY }
      remember(event.target)
    },
    true
  )
  document.addEventListener(
    "keydown",
    (event) => {
      if (["Shift", "Control", "Alt", "Meta", "Tab", "Escape"].includes(event.key) || event.repeat) return
      const { activeElement } = document
      remember(activeElement)
      const at = activeElement?.getBoundingClientRect()
      point =
        at && activeElement !== document.body
          ? { x: at.left, y: at.bottom }
          : middle()
    },
    true
  )
  // A screen reader clicks with neither. Such a click counts no presses, and
  // nor does the keyboard's, which lands on the same thing again. A file box
  // is clicked by its button, which is what was really clicked.
  document.addEventListener(
    "click",
    (event) => {
      if (event.detail > 0) return
      if (event.target instanceof HTMLInputElement && event.target.type === "file") return
      remember(event.target)
    },
    true
  )
}

/**
 * Where a dropdown opened by the last click hangs: the button clicked, or the
 * ⋮ it was in when that menu has shut, or the point of a right-click. Call it
 * once the screen has been redrawn, so a menu that shut is known to have.
 */
export function lastClickSpot(): ClickSpot {
  for (const { element, rect } of chain) {
    // A menu's row goes when it is picked, though not always by now.
    const shut = element.closest('[data-state="closed"][data-slot$="-content"], [role^=menuitem]') !== null
    if (element.isConnected && !shut) {
      if (element.getBoundingClientRect().width > 0) return element
      // A right-click menu hangs from a point, not a button.
      return { x: rect.left, y: rect.top }
    }
  }
  const outer = chain.at(-1)
  return outer && chain.length > 1 ? { x: outer.rect.left, y: outer.rect.bottom } : (point ?? middle())
}

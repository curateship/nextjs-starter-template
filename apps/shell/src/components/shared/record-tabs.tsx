import * as React from "react"
import { EllipsisVerticalIcon } from "lucide-react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { underlineTabClassName } from "@/components/shared/dashboard-tabs"
import { PanelCard } from "@/components/shared/panel-card"
import { NoticePlaceContext } from "@/components/shared/record-status"
import { tabsThatFit, useTabWidths } from "@/components/shared/three-panel/more-tabs"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useSlidingPill } from "@/lib/hooks/use-sliding-pill"
import { recordTabStorageKey, useRememberedChoice } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/** One tab of a block. Without `lines` it isn't drawn, so a record leaves out what it has nothing for. */
export type RecordTab = {
  /** Plain characters only. The tab picked last is kept under it, so it is never renamed. */
  key: string
  name: string
  lines: React.ReactNode
  /** Opens the tab, and the block, when it turns true: a line inside it stops the save. */
  openWhen?: boolean
}

type Offered = RecordTab | null | false

/**
 * Three tabs at most (Tyler, 1 Jan 2027: "max 3 tabs, the extras should find a
 * new location"). A fourth fails the type check. What doesn't fit joins the tab
 * it belongs with, or is a block of its own below.
 */
export type RecordTabList = readonly [Offered?, Offered?, Offered?]

/** Between two tabs, as a list's tabs have (Tyler, 1 Jan 2027, of 12: "Tabs too close together"). */
const GAP_PX = 20

/** The ⋮. Its own padding is the space before it, so a second tab still fits the narrowest panel. */
const DOTS_PX = 28

/**
 * Related blocks of a record as one block with a row of tabs under its heading
 * (Tyler, 1 Jan 2027: "Combine relevant blocks into one big block with
 * horizontal tabs"). `RecordDetails` draws it for Details. A second block about
 * one thing, such as an idea's Analysis, uses it with its own icon and title.
 *
 * - **The heading folds the whole block.** One tab alone has no row of tabs.
 * - **Three tabs at most.** In a panel too narrow for them, the last goes into
 *   a ⋮ after them. None is cut in half.
 * - **The tab picked last** is kept in this browser for that kind of record. A
 *   record without that tab shows its first one.
 * - **Every tab stays drawn,** hidden, so what needs a look in one still
 *   reaches the dot after the record's name, and a click on it opens the tab.
 */
export function RecordTabs({
  storageId,
  icon,
  title,
  tabs: offered,
  openWhen = false,
}: {
  /** Plain characters only. It names what this browser remembers: open or folded, and the tab. */
  storageId: string
  icon: React.ReactNode
  title: string
  tabs: RecordTabList
  openWhen?: boolean
}) {
  const tabs = offered.filter((tab): tab is RecordTab => Boolean(tab) && hasLines((tab as RecordTab).lines))
  const keys = useSameList(tabs.map((tab) => tab.key).join(" "))
  const [picked, pick] = useRememberedChoice(recordTabStorageKey(storageId), keys[0], keys)
  const shown = tabs.find((tab) => tab.key === picked) ?? tabs[0]

  const wanting = tabs.find((tab) => tab.openWhen)?.key
  React.useEffect(() => {
    if (wanting) pick(wanting)
  }, [wanting, pick])

  // A click on what needs a look opens its tab, and the block when it is folded.
  const [called, setCalled] = React.useState(false)
  const callTo = (key: string) => {
    pick(key)
    setCalled(true)
    requestAnimationFrame(() => setCalled(false))
  }

  if (!shown) return null
  return (
    <PanelCard icon={icon} storageId={storageId} title={title} openWhen={openWhen || Boolean(wanting) || called}>
      <TabsPrimitive.Root value={shown.key} onValueChange={pick} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {tabs.length > 1 ? <TabRow title={title} tabs={tabs} shown={shown} onPick={pick} /> : null}
        {tabs.map((tab) => (
          <TabsPrimitive.Content
            key={tab.key}
            value={tab.key}
            forceMount
            // The lines in it are the next stop, not the box round them.
            tabIndex={-1}
            {...(tabs.length > 1 ? null : { role: undefined, "aria-labelledby": undefined })}
            data-record-tab={tab.key}
            className="grid grid-cols-[minmax(0,1fr)] gap-4 outline-none data-[state=inactive]:hidden"
          >
            <NoticePlaceContext.Provider value={() => callTo(tab.key)}>{tab.lines}</NoticePlaceContext.Provider>
          </TabsPrimitive.Content>
        ))}
      </TabsPrimitive.Root>
    </PanelCard>
  )
}

/** The same list until the keys in it change, so the remembered tab is read again only then. */
function useSameList(keys: string) {
  return React.useMemo(() => keys.split(" "), [keys])
}

/** False for what draws nothing by itself: no lines handed over, or a list of none. */
function hasLines(lines: React.ReactNode): boolean {
  return Array.isArray(lines) ? lines.some(hasLines) : lines !== null && lines !== undefined && lines !== false && lines !== ""
}

function TabRow({ title, tabs, shown, onPick }: { title: string; tabs: readonly RecordTab[]; shown: RecordTab; onPick: (key: string) => void }) {
  const { roomRef, rulerRef, widths } = useTabWidths(tabs.map((tab) => tab.name).join("|"))
  const dotsRef = React.useRef<HTMLButtonElement>(null)
  // Each copy counts the space after it, which the last one doesn't need.
  const room = (widths?.room ?? 0) + GAP_PX
  const all = tabsThatFit(tabs, tabs, shown, widths && { ...widths, room })
  const drawn = all.length === tabs.length ? tabs : tabsThatFit(tabs, tabs, shown, widths && { ...widths, room: room - DOTS_PX })
  const inDots = tabs.filter((tab) => !drawn.includes(tab))
  const { trackRef, trackProps, pillProps } = useSlidingPill<HTMLDivElement>({
    selected: '[data-slot="record-tab"][data-state="active"]',
    observe: '[data-slot="record-tab"]',
    attributes: ["data-state"],
    variant: "underline",
  })
  return (
    <div
      data-slot="record-tabs-row"
      // Its line goes to the block's edges, and its words start where the lines' words do.
      className={cn("relative -mx-4 border-b px-4", !widths && "overflow-hidden")}
    >
      <div ref={roomRef} className="-mb-px flex h-9 items-stretch">
        <div ref={trackRef} {...trackProps} className="relative flex min-w-0 items-stretch">
          <span {...pillProps} />
          <TabsPrimitive.List
            loop={false}
            aria-label={title}
            className="flex min-w-0 items-stretch"
            style={{ gap: GAP_PX }}
            onKeyDown={(event) => {
              const last = event.currentTarget.lastElementChild
              if (event.key !== "ArrowRight" || event.target !== last || !dotsRef.current) return
              event.preventDefault()
              dotsRef.current.focus()
            }}
          >
            {drawn.map((tab) => (
              <TabsPrimitive.Trigger
                key={tab.key}
                value={tab.key}
                data-slot="record-tab"
                className={cn(underlineTabClassName, "min-w-0 cursor-pointer")}
              >
                <span className="truncate">{tab.name}</span>
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
        </div>
        {inDots.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                ref={dotsRef}
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`More tabs of ${title}`}
                // The row is one stop of the Tab key, and the right arrow goes on from the last tab to here.
                tabIndex={-1}
                className="my-auto ml-auto shrink-0 text-muted-foreground"
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft") return
                  event.preventDefault()
                  trackRef.current?.querySelector<HTMLElement>('[data-slot="record-tab"]:last-of-type')?.focus()
                }}
              >
                <EllipsisVerticalIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max max-w-64 min-w-32">
              {inDots.map((tab) => (
                <DropdownMenuItem key={tab.key} onSelect={() => onPick(tab.key)}>
                  {tab.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div aria-hidden inert className="absolute inset-x-0 top-0 h-0 overflow-hidden">
        <div ref={rulerRef} className="invisible flex w-max text-sm font-medium whitespace-nowrap">
          {tabs.map((tab) => (
            <span key={tab.key} style={{ paddingRight: GAP_PX }}>
              {tab.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

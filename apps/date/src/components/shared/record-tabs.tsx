import * as React from "react"
import { EllipsisVerticalIcon } from "lucide-react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { underlineTabClassName, useDashboardTabStyle } from "@/components/shared/dashboard-tabs"
import { PanelCard } from "@/components/shared/panel-card"
import { NoticePlaceContext } from "@/components/shared/record-status"
import { tabsThatFit, useTabWidths } from "@/components/shared/three-panel/more-tabs"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InfoTip } from "@/components/ui/field-label"
import { TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSlidingPill } from "@/lib/hooks/use-sliding-pill"
import { recordTabStorageKey, useRememberedChoice } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/** One tab of a block. Without `lines` it isn't drawn, so a record leaves out what it has nothing for. */
export type RecordTab = {
  /** Plain characters only. The tab picked last is kept under it, so it is never renamed. */
  key: string
  name: string
  /** How many things are in it, drawn after the name as a list's tabs draw theirs. */
  count?: number
  /**
   * What the lines in it mean, behind an "i": the one a block's heading has.
   * It stands at the end of the row of tabs while this tab shows. With one
   * tab left there is no row, and it is the heading's own "i".
   */
  tip?: React.ReactNode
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

/** The grey track around a row of pills: 2px on each side (`TabsList`'s `p-0.5`). */
const PILL_TRACK_PX = 4

/** Between the grey track and the ⋮, which has no line to sit on there. */
const PILL_DOTS_GAP_PX = 4

/** The "i" of the tab showing, 14px, and the 8px before it. */
const TIP_PX = 22

/**
 * Related blocks of a record as one block with a row of tabs under its heading
 * (Tyler, 1 Jan 2027: "Combine relevant blocks into one big block with
 * horizontal tabs"). `RecordDetails` draws it for Details. A second block about
 * one thing, such as an idea's Analysis, uses it with its own icon and title.
 *
 * - **The heading folds the whole block.** One tab alone has no row of tabs.
 * - **The row follows Settings → Styling → Dashboard tabs,** pills or words
 *   with a line under the one showing, like the tabs in a panel's header.
 * - **Three tabs at most.** In a panel too narrow for them, the last goes into
 *   a ⋮ after them. None is cut in half.
 * - **The tab picked last** is kept in this browser for that kind of record. A
 *   record without that tab shows its first one.
 * - **A tab's `tip`** is an "i" at the end of the row while that tab shows, the
 *   same one a block's heading has.
 * - **Every tab stays drawn,** hidden, so what needs a look in one still
 *   reaches the dot after the record's name, and a click on it opens the tab.
 */
export function RecordTabs({
  storageId,
  icon,
  title,
  tabs: offered,
  openWhen = false,
  startShut = false,
}: {
  /** Plain characters only. It names what this browser remembers: open or folded, and the tab. */
  storageId: string
  icon: React.ReactNode
  title: string
  tabs: RecordTabList
  openWhen?: boolean
  /** Folded until somebody opens it, for a block over something more important, such as a conversation. */
  startShut?: boolean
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
    <PanelCard
      icon={icon}
      storageId={storageId}
      title={title}
      tip={tabs.length > 1 ? undefined : shown.tip}
      openWhen={openWhen || Boolean(wanting) || called}
      startShut={startShut}
    >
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

type RowProps = { title: string; tabs: readonly RecordTab[]; shown: RecordTab; onPick: (key: string) => void }

/**
 * The row in the style the site picked in Settings → Styling → Dashboard tabs,
 * as every other row of tabs is (Tyler's task of 1 Jan 2027: "not using the
 * standard Ui thats already in settings", and his tick on "Follow Styling
 * setting").
 */
function TabRow(props: RowProps) {
  return useDashboardTabStyle() === "underline" ? <UnderlineRow {...props} /> : <PillRow {...props} />
}

/**
 * Which tabs have room and which go in the ⋮, measured on unseen copies.
 * `spare` is what the row has beyond its tabs' own widths, and `dots` is what
 * the ⋮ takes when it is needed.
 */
function useFittingTabs({ tabs, shown }: Pick<RowProps, "tabs" | "shown">, spare: number, dots: number) {
  const { roomRef, rulerRef, widths } = useTabWidths(tabs.map((tab) => `${tab.name} ${tab.count ?? ""}`).join("|"))
  const room = (widths?.room ?? 0) + spare
  const all = tabsThatFit(tabs, tabs, shown, widths && { ...widths, room })
  const drawn = all.length === tabs.length ? tabs : tabsThatFit(tabs, tabs, shown, widths && { ...widths, room: room - dots })
  return { roomRef, rulerRef, measured: widths !== null, drawn, inDots: tabs.filter((tab) => !drawn.includes(tab)) }
}

/**
 * The right arrow on the last tab goes on to the ⋮: the row is one stop of the Tab key. The ⋮ is found from the
 * row the key was pressed in, which is also how it finds its way back.
 */
function onToDots(event: React.KeyboardEvent<HTMLElement>) {
  const tabs = event.currentTarget.querySelectorAll("[role=tab]")
  const dots = event.currentTarget.closest("[data-slot=record-tabs-row]")?.querySelector<HTMLElement>("[data-record-tabs-dots]")
  if (event.key !== "ArrowRight" || event.target !== tabs[tabs.length - 1] || !dots) return
  event.preventDefault()
  dots.focus()
}

function UnderlineRow({ title, tabs, shown, onPick }: RowProps) {
  // Each copy counts the space after it, which the last one doesn't need.
  const { roomRef, rulerRef, measured, drawn, inDots } = useFittingTabs({ tabs, shown }, GAP_PX - tipRoom(shown), DOTS_PX)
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
      className={cn("relative -mx-4 border-b px-4", !measured && "overflow-hidden")}
    >
      <div ref={roomRef} className="-mb-px flex h-9 items-stretch">
        <div ref={trackRef} {...trackProps} className="relative flex min-w-0 items-stretch">
          <span {...pillProps} />
          <TabsPrimitive.List
            loop={false}
            aria-label={title}
            className="flex min-w-0 items-stretch"
            style={{ gap: GAP_PX }}
            onKeyDown={onToDots}
          >
            {drawn.map((tab) => (
              <TabsPrimitive.Trigger
                key={tab.key}
                value={tab.key}
                data-slot="record-tab"
                aria-label={spokenName(tab)}
                className={cn(underlineTabClassName, "min-w-0 cursor-pointer gap-1.5")}
              >
                <TabWords tab={tab} />
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
        </div>
        <TabTip tab={shown} />
        <MoreTabsDots title={title} tabs={inDots} pushed={!shown.tip} onPick={onPick} />
      </div>
      <TabRuler ref={rulerRef} tabs={tabs} copyStyle={{ paddingRight: GAP_PX }} />
    </div>
  )
}

/** The shell's grey pills, at the size every other pill row has. */
function PillRow({ title, tabs, shown, onPick }: RowProps) {
  const { roomRef, rulerRef, measured, drawn, inDots } = useFittingTabs(
    { tabs, shown },
    -PILL_TRACK_PX - tipRoom(shown),
    DOTS_PX + PILL_DOTS_GAP_PX
  )
  return (
    <div data-slot="record-tabs-row" className={cn("relative", !measured && "overflow-hidden")}>
      <div ref={roomRef} className="flex h-8 items-center">
        <TabsList loop={false} aria-label={title} className="max-w-full min-w-0 justify-start" onKeyDown={onToDots}>
          {drawn.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key} aria-label={spokenName(tab)} className="min-w-0 cursor-pointer gap-1.5">
              <TabWords tab={tab} />
            </TabsTrigger>
          ))}
        </TabsList>
        <TabTip tab={shown} />
        <MoreTabsDots title={title} tabs={inDots} pushed={!shown.tip} onPick={onPick} />
      </div>
      <TabRuler ref={rulerRef} tabs={tabs} copyClassName="px-3" />
    </div>
  )
}

/** What the "i" of the tab showing takes from the row. Nothing without one. */
const tipRoom = (tab: RecordTab) => (tab.tip ? TIP_PX : 0)

/** The "i" of the tab showing, at the end of the row, before the ⋮. */
function TabTip({ tab }: { tab: RecordTab }) {
  if (!tab.tip) return null
  return <InfoTip about={tab.name} tip={tab.tip} className="my-auto ml-auto" />
}

/** "Open tasks, 4": the count is drawn for the eye only, so the name says it. */
const spokenName = (tab: RecordTab) => (tab.count === undefined ? undefined : `${tab.name}, ${tab.count.toLocaleString()}`)

/** A tab's name and how many are in it. In a tight row the name gives way first. */
function TabWords({ tab }: { tab: RecordTab }) {
  return (
    <>
      <span className="truncate">{tab.name}</span>
      {tab.count === undefined ? null : <TabsCount>{tab.count.toLocaleString()}</TabsCount>}
    </>
  )
}

/** The tabs there is no room for. Nothing when every tab fits. */
function MoreTabsDots({
  title,
  tabs,
  pushed,
  onPick,
}: {
  title: string
  tabs: readonly RecordTab[]
  /** It goes to the row's right end itself. Off when the "i" before it already has. */
  pushed: boolean
  onPick: (key: string) => void
}) {
  if (!tabs.length) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          data-record-tabs-dots=""
          aria-label={`More tabs of ${title}`}
          // The row is one stop of the Tab key, and the right arrow goes on from the last tab to here.
          tabIndex={-1}
          className={cn("my-auto shrink-0 text-muted-foreground", pushed ? "ml-auto" : "ml-1")}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft") return
            event.preventDefault()
            const before = event.currentTarget.closest("[data-slot=record-tabs-row]")?.querySelectorAll<HTMLElement>("[role=tab]")
            before?.[before.length - 1]?.focus()
          }}
        >
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-64 min-w-32">
        {tabs.map((tab) => (
          <DropdownMenuItem key={tab.key} aria-label={spokenName(tab)} onSelect={() => onPick(tab.key)}>
            {tab.name}
            {tab.count === undefined ? null : <TabsCount className="ml-auto">{tab.count.toLocaleString()}</TabsCount>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Unseen copies of every tab's name, each as wide as its tab and the space it counts with it. */
function TabRuler({
  ref,
  tabs,
  copyClassName,
  copyStyle,
}: {
  ref: React.RefObject<HTMLDivElement | null>
  tabs: readonly RecordTab[]
  copyClassName?: string
  copyStyle?: React.CSSProperties
}) {
  return (
    <div aria-hidden inert className="absolute inset-x-0 top-0 h-0 overflow-hidden">
      <div ref={ref} className="invisible flex w-max text-sm font-medium whitespace-nowrap">
        {tabs.map((tab) => (
          <span key={tab.key} className={cn("inline-flex items-center gap-1.5", copyClassName)} style={copyStyle}>
            <TabWords tab={tab} />
          </span>
        ))}
      </div>
    </div>
  )
}

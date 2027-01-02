import * as React from "react"
import { PlusIcon } from "lucide-react"

import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { HiddenBlocksContext, LockedPageContext } from "@/components/shared/notes/block-card"
import { MenuPanelRow } from "@/components/shared/notes/menu-views"
import type { AppBlock } from "@/components/shared/notes/note-block-nodes"
import { PageCover } from "@/components/shared/notes/page-cover"
import { CoverViewRow, LockRow, type CoverEverywhere } from "@/components/shared/notes/page-rows"
import { SavingDocument } from "@/components/shared/notes/saving-document"
import { TabbedMenu, useTabbedMenuState, type MySettingsTab, type TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import {
  DashboardsBlock,
  DashboardsBlockProvider,
  type DashboardsBlockRows,
} from "@/components/shared/three-panel/dashboards-block"
import { SidePanelCollapseButton, useShowLeftPanel } from "@/components/shared/three-panels"
import { RULER, RULERS, useRowFit } from "@/components/shared/use-row-fit"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { pageWithBlockMoved, pageWithoutBlock, type StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** How a dashboard's left page is saved: its words, its lock and its cover, the site's own. */
export type DashboardPageApi = {
  save: (body: string) => Promise<unknown>
  lock: (locked: boolean) => Promise<unknown>
  setCover: (cover: { coverUrl: string | null; coverImages: string[] }) => Promise<unknown>
  message: (error: unknown) => string
}

/**
 * For an app that holds the page's words when a save is refused, until they
 * are in. The ones held are drawn in place of the saved ones, and a block
 * moved or removed on a locked page is taken out of them.
 */
export type HeldWords = {
  /** The words held now, or undefined when every one is in. */
  body: string | undefined
  /** Saves what was typed, holds it when that is refused, and says why itself. */
  save: (body: string) => Promise<unknown>
  /** A block's change was saved, which had every held word in it. */
  onSaved: () => void
  /** The keyboard left the page. */
  onLeave: () => void
}

/** The header's side space, its collapse button, the + and the ⋮, with the gaps between them. */
const HEADER_BUTTONS_PX = 116

const NO_BLOCKS: readonly string[] = []

/** `?setting=settings` opens the ⋮ at its Settings tab and no row, for a link that means all of them. */
const WHOLE_TAB = "settings"

/**
 * The left panel of every three-panel dashboard: Admin, CRM, Automations and
 * each app's own (Tyler, 31 Dec 2026: "We need all 3 panels dashboard to share
 * the Ui so one change for one changes for all").
 *
 * - **Header:** the collapse button, the dashboard's name, the + that adds
 *   something, and the ⋮. When the name and the + don't both fit, the + goes
 *   into the ⋮ as its first row.
 * - **The ⋮:** Settings (the page's cover, the dashboard's own rows, its
 *   toggles, Lock blocks at the foot), then its `tabs`.
 * - **Page:** the site's own, written on like any page in the design, with the
 *   fixed Dashboards block and the "/" blocks. While it is read, or when it
 *   could not be, the Dashboards block stands alone.
 * - **`readOnly`**, as with no signal: everything reads and nothing changes,
 *   so the ⋮ and the + go and the page can't be written on.
 */
export function DashboardPagePanel({
  title,
  menuLabel = `${title} settings`,
  menuState: menuFromOutside,
  add,
  addLabel,
  settings,
  settingsToggles,
  tabs = [],
  coverEverywhere,
  page,
  error,
  onRetry,
  api,
  onPageChange,
  dashboards,
  appBlocks,
  blocks = (children) => children,
  readOnly = false,
  held,
  hiddenBlocks = NO_BLOCKS,
  asked,
}: {
  title: string
  menuLabel?: string
  /** The ⋮'s open state, when something outside opens it, such as a widget's Manage widgets. */
  menuState?: TabbedMenuState
  /** The + and its dropdown. */
  add?: React.ReactNode
  /** What the + is called as a row of the ⋮: "New job". */
  addLabel?: string
  /** The dashboard's own rows of Settings, under the page's. */
  settings?: React.ReactNode
  /** Under them, a `MenuBand` for each three or more that belong together, such as the plans a dashboard sells. */
  settingsToggles?: React.ReactNode
  /** The ⋮'s tabs after Settings. */
  tabs?: MySettingsTab[]
  /** Puts the cover showing on the app's other dashboards too. */
  coverEverywhere?: Omit<CoverEverywhere, "describeError">
  /** Null while the page is first read, or when the read failed. */
  page: StoredPage | null
  error: string | null
  onRetry: () => void
  api: DashboardPageApi
  /** What changed, merged into the page as it is by then, so a slow save never puts back older words. */
  onPageChange: (change: Partial<StoredPage>) => void
  dashboards: DashboardsBlockRows
  /** Every block the page may hold. Made once: the editor's blocks must not change while the page shows. */
  appBlocks: readonly AppBlock[]
  /** Wraps the page in the provider of the dashboard's other blocks. */
  blocks?: (children: React.ReactNode) => React.ReactNode
  /** Nothing here can be changed for now, such as with no signal. */
  readOnly?: boolean
  held?: HeldWords
  /** Blocks that stay on the page and are not drawn now, by their node's name (`HiddenBlocksContext`). */
  hiddenBlocks?: readonly string[]
  /** The row of Settings the address names, or `settings` for the tab itself, which the ⋮ opens at, and what takes it out of the address as the ⋮ closes. */
  asked?: { setting: string; onClosed: () => void } | null
}) {
  const [busy, setBusy] = React.useState(false)
  const ownMenu = useTabbedMenuState()
  const menu = menuFromOutside ?? ownMenu
  const setting = asked?.setting
  // The row that has opened already, so closing its box doesn't open it again.
  const [answered, setAnswered] = React.useState<string>()
  if (!setting && answered) setAnswered(undefined)
  const showLeft = useShowLeftPanel()
  const { openAt } = menu
  React.useEffect(() => {
    if (!setting) return
    showLeft?.()
    openAt("settings")
  }, [setting, showLeft, openAt])
  const [pageBlocks] = React.useState(appBlocks)

  const change = async (values: Partial<StoredPage>, work: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await work()
      onPageChange(values)
    } catch (failure) {
      showErrorToast(api.message(failure))
    } finally {
      setBusy(false)
    }
  }

  // The page as it is on screen, with any words still held.
  const written = held?.body ?? page?.body ?? ""
  const saveBlocks = async (body: string) => {
    await api.save(body)
    held?.onSaved()
  }
  const shut = Boolean(page?.locked) || readOnly

  const lockedPage = page && !readOnly
    ? {
        locked: page.locked,
        // Unlocked, then saved without the block (Tyler, 9 Nov 2026: "Ask, then unlock and delete").
        removeBlock: async (nodeName: string) => {
          const body = pageWithoutBlock(written, nodeName)
          await change({ locked: false, body }, async () => {
            await api.lock(false)
            await saveBlocks(body)
          })
        },
        // Unlocked just long enough to save the new order, then locked again
        // (Tyler, 15 Nov 2026: "Every block should have this function").
        moveBlock: async (nodeName: string, direction: -1 | 1) => {
          const body = pageWithBlockMoved(written, nodeName, direction, hiddenBlocks)
          if (body === written) return
          await change({ body }, async () => {
            await api.lock(false)
            try {
              await saveBlocks(body)
            } finally {
              await api.lock(true)
            }
          })
        },
      }
    : null

  const { rowRef, rulersRef, fit } = useRowFit(title)
  // Only once the ⋮ is there to hold it.
  const addInMenu = Boolean(add && addLabel && page && !readOnly) && fit > 0
  const addRef = React.useRef<HTMLSpanElement>(null)
  // The ⋮ hands the keyboard over rather than taking it back, which would count
  // as a press outside the form it opens and shut it again.
  const handingOver = React.useRef(false)
  const openAdd = () => {
    handingOver.current = true
    menu.onOpenChange(false)
    requestAnimationFrame(() => requestAnimationFrame(() => addRef.current?.querySelector("button")?.click()))
  }

  return (
    // Named, so the header and the blocks know when the panel is at its narrowest and give the names their room.
    <div className="@container/left-panel relative flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <PageCover url={page?.coverUrl ?? null} />
      {/* Its own div, so the shell's table line under a header never matches it. */}
      <div ref={rowRef} className="relative shrink-0">
        <DashboardCardHeader className={cn("gap-1 @max-[11rem]/left-panel:gap-0", page?.coverUrl && "border-b-transparent")}>
          <SidePanelCollapseButton side="left" label="Hide the menu" />
          <span className={cn("min-w-0 flex-1 truncate pl-1 @max-[11rem]/left-panel:-ml-1 @max-[11rem]/left-panel:text-[0.8125rem] @max-[8.5rem]/left-panel:text-xs @max-[8.5rem]/left-panel:leading-tight @max-[8.5rem]/left-panel:whitespace-normal", dashboardCardHeadingClassName)}>
            {title}
          </span>
          {/* Unseen, it keeps its place, so its form still hangs from the header. */}
          <span ref={addRef} className={addInMenu ? "invisible absolute top-3 right-3" : "contents"}>
            {readOnly ? null : add}
          </span>
          {page && !readOnly ? (
            <TabbedMenu
              flat
              label={menuLabel}
              // Opens over the middle rather than past the panel's left edge.
              align="start"
              // Tyler, 30 Dec 2026: "reduce the left 3 dot dropdown width 10%".
              width="18.4rem"
              open={menu.open}
              onOpenChange={(open) => {
                menu.onOpenChange(open)
                if (!open) asked?.onClosed()
              }}
              asked={setting && setting !== WHOLE_TAB && setting !== answered ? setting : null}
              onAnswered={() => setAnswered(setting)}
              tab={menu.tab}
              onTabChange={menu.onTabChange}
              onCloseAutoFocus={(event) => {
                if (!handingOver.current) return
                handingOver.current = false
                event.preventDefault()
              }}
              tabs={[
                {
                  value: "settings",
                  label: "Settings",
                  content: (
                    <div className="grid grid-cols-[minmax(0,1fr)]">
                      {addInMenu && addLabel ? (
                        <MenuPanelRow id="menu-add" icon={<PlusIcon />} title={addLabel} onOpen={openAdd} />
                      ) : null}
                      <div className="grid p-1.5">
                        <CoverViewRow
                          cover={{
                            url: page.coverUrl,
                            images: page.coverImages,
                            busy,
                            set: ({ url, images }) => {
                              const cover = { coverUrl: url, coverImages: images }
                              void change(cover, () => api.setCover(cover))
                            },
                          }}
                          everywhere={coverEverywhere ? { ...coverEverywhere, describeError: api.message } : undefined}
                        />
                        {settings}
                      </div>
                      {settingsToggles}
                    </div>
                  ),
                  // Under every row (Tyler, 9 Nov 2026: "this should be in the bottom").
                  footer: (
                    <LockRow
                      locked={page.locked}
                      busy={busy}
                      onLock={(locked) => void change({ locked }, () => api.lock(locked))}
                    />
                  ),
                },
                ...tabs,
              ]}
            />
          ) : null}
        </DashboardCardHeader>
        <div ref={rulersRef} aria-hidden inert className={RULERS}>
          <div className={RULER} style={{ paddingRight: HEADER_BUTTONS_PX }}>
            <span className={cn("pl-1 whitespace-nowrap", dashboardCardHeadingClassName)}>{title}</span>
          </div>
        </div>
      </div>

      <ScrollArea className="relative min-h-0 flex-1">
        <div
          data-side-panel-body=""
          className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)] pt-0")}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) held?.onLeave()
          }}
        >
          <DashboardsBlockProvider value={dashboards}>
            {page ? (
              blocks(
                <LockedPageContext.Provider value={lockedPage}>
                <HiddenBlocksContext.Provider value={hiddenBlocks}>
                  <SavingDocument
                    // A lock reads again from the start, so the editor and the
                    // lock always agree on what the page holds.
                    key={shut ? "locked" : "open"}
                    value={written}
                    locked={shut}
                    appBlocks={pageBlocks}
                    placeholder="Write something, or type / for blocks"
                    onSave={async (body) => {
                      // Kept before the save goes, so anything drawing the page
                      // afresh while it is on its way starts from what was typed.
                      onPageChange({ body })
                      if (held) return held.save(body)
                      try {
                        await api.save(body)
                      } catch (failure) {
                        showErrorToast(api.message(failure))
                      }
                    }}
                  />
                </HiddenBlocksContext.Provider>
                </LockedPageContext.Provider>
              )
            ) : (
              <>
                <div className="mt-3.75 overflow-hidden rounded-[var(--shell-block-radius,1rem)] border">
                  <DashboardsBlock />
                </div>
                {error ? <ErrorRow message={error} onRetry={onRetry} /> : <LoadingRow label="Reading the page…" />}
              </>
            )}
          </DashboardsBlockProvider>
        </div>
      </ScrollArea>
    </div>
  )
}

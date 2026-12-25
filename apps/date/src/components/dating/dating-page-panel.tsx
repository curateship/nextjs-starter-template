import * as React from "react"
import { LayoutDashboardIcon, Loader2Icon, PauseIcon, PlayIcon, PlusIcon } from "lucide-react"

import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { BlockCard, LockedPageContext } from "@/components/shared/notes/block-card"
import { PageCover } from "@/components/shared/notes/page-cover"
import { CoverRow, LockRow } from "@/components/shared/notes/page-rows"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { SavingDocument } from "@/components/shared/notes/saving-document"
import { MenuFooterButton, TabbedMenu, type MySettingsTab, type TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { lockDatingPage, saveDatingPage, setDatingPageCoverPhoto } from "@/lib/api/dating/page"
import { datingErrorMessage } from "@/lib/dating/errors"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { pageWithBlockMoved, pageWithoutBlock, type StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { DatingTitle } from "./apps"
import { DATING_BLOCKS, DatingBlocksProvider, DatingSectionsBlock, type DatingBlocks } from "./dating-blocks"
import { AppsGroup, PhoneAndProfileGroup, type DatingMenuActions } from "./dating-menu"
import { DatingRulesTab, DatingYouTab, GoogleCalendarGroup, useDatingSettings, type RulesTab } from "./dating-settings"
import { appsToAdd } from "./phone-apps"

/**
 * The Dating dashboard's left panel, in the Admin 3 panel design (task
 * "features/07-three-panel-design"), built as the shell's Automations page is
 * (`automation-page-panel.tsx`):
 *
 * - **Header:** the collapse button at the outer edge, Dating with the apps
 *   set up under it, then the ⋮.
 * - **The ⋮** took the place of the cog's settings window (Tyler, 18 Nov 2026:
 *   "THe left panel cog needs to be changed to a 3 dot dropdown and the modal
 *   needs to be a dropdown with the new dropdown ui"): General (the phones and
 *   My Tinder profile, each app with its Pause and Delete, Cover photo, Google
 *   Calendar, Add an app, Pause everything, Lock blocks), You, Rules and
 *   Widgets.
 * - **Page:** one for every app, written on like any page in the design, with
 *   the basic "/" blocks, Date's Leads block and the fixed Dashboards block.
 *   It comes with the dashboard, so there is no loading state. A page that
 *   could not be read leaves the Dashboards block, drawn as the real block
 *   is, over the error and its Try again.
 */
export function DatingPagePanel({
  data,
  page,
  error,
  onRetry,
  blocks,
  menuActions,
  onPageChange,
  menu,
  widgetsTab,
  rulesTab,
  onRulesTab,
  onChanged,
}: {
  data: DatingDashboard
  /** Null when the page could not be read; `error` then says why. */
  page: StoredPage | null
  error: string | null
  onRetry: () => void
  blocks: DatingBlocks
  /** What the ⋮'s General tab opens and does. */
  menuActions: DatingMenuActions
  onPageChange: (page: StoredPage) => void
  /** The ⋮'s open state and tab, held by the dashboard so a widget's Manage widgets opens it at Widgets. */
  menu: TabbedMenuState
  widgetsTab: React.ReactNode
  /** Whose Rules the Rules tab shows, held by the dashboard so a chat's Rules opens its own app's. */
  rulesTab: RulesTab
  onRulesTab: (tab: RulesTab) => void
  /** Something set up in the Rules tab changed the dashboard, so it is read again. */
  onChanged: () => void
}) {
  const [saving, setSaving] = React.useState(false)
  const settings = useDatingSettings()
  const apps = data.apps.map((item) => item.app)
  const { busy, onAddApp, onPause } = menuActions
  // Each of these opens something of its own, so the ⋮ closes behind it.
  const closing =
    <Args extends unknown[]>(work: (...args: Args) => void) =>
    (...args: Args) => {
      menu.onOpenChange(false)
      work(...args)
    }
  const appActions: DatingMenuActions = {
    ...menuActions,
    onDeleteApp: closing(menuActions.onDeleteApp),
    // Pause asks until when in a window of its own; Resume acts at once, and the row shows it.
    onPause: (what, paused) => (paused ? closing(onPause)(what, paused) : onPause(what, paused)),
  }

  const change = async (values: Partial<StoredPage>, save: () => Promise<unknown>) => {
    if (!page) return
    setSaving(true)
    try {
      await save()
      onPageChange({ ...page, ...values })
    } catch (changeError) {
      showErrorToast(datingErrorMessage(changeError))
    } finally {
      setSaving(false)
    }
  }

  // Delete block and Move up or down on the locked page: unlocked just long
  // enough to save, as on every page in the design.
  const lockedPage = page
    ? {
        locked: page.locked,
        removeBlock: async (nodeName: string) => {
          const body = pageWithoutBlock(page.body, nodeName)
          await change({ locked: false, body }, async () => {
            await lockDatingPage(false)
            await saveDatingPage(body)
          })
        },
        moveBlock: async (nodeName: string, direction: -1 | 1) => {
          const body = pageWithBlockMoved(page.body, nodeName, direction)
          if (body === page.body) return
          await change({ body }, async () => {
            await lockDatingPage(false)
            try {
              await saveDatingPage(body)
            } finally {
              await lockDatingPage(true)
            }
          })
        },
      }
    : null

  const tabs: MySettingsTab[] = [
    {
      value: "general",
      label: "General",
      content: (
        <div className="grid">
          <div className="grid gap-3 p-3">
            <PhoneAndProfileGroup data={data} onOpen={closing(menuActions.onOpen)} />
            <AppsGroup data={data} actions={appActions} />
            {page ? (
              <PickGroup title="Page">
                <CoverRow
                  cover={{
                    url: page.coverUrl,
                    images: page.coverImages,
                    busy: saving,
                    set: ({ url, images }) => {
                      const cover = { coverUrl: url, coverImages: images }
                      void change(cover, () => setDatingPageCoverPhoto(cover))
                    },
                  }}
                />
              </PickGroup>
            ) : null}
            <GoogleCalendarGroup />
          </div>
          {/* The action rows sit at the same edge as Lock blocks under them
              (Tyler, 18 Nov 2026: "fix the buttons ui"). */}
          <div className="grid px-1.5 pb-1.5">
            {appsToAdd(data).length ? (
              <MenuFooterButton
                icon={<PlusIcon />}
                onClick={closing(onAddApp)}
              >
                Add an app
              </MenuFooterButton>
            ) : null}
            {apps.length || data.everythingPaused ? (
              <MenuFooterButton
                icon={busy === "pause:everything" ? <Loader2Icon className="animate-spin" /> : data.everythingPaused ? <PlayIcon /> : <PauseIcon />}
                disabled={busy === "pause:everything"}
                onClick={() => appActions.onPause("everything", !data.everythingPaused)}
              >
                {data.everythingPaused ? "Resume everything" : "Pause everything"}
              </MenuFooterButton>
            ) : null}
          </div>
        </div>
      ),
      footer: page ? <LockRow locked={page.locked} busy={saving} onLock={(locked) => void change({ locked }, () => lockDatingPage(locked))} /> : undefined,
    },
    { value: "you", label: "You", content: <DatingYouTab store={settings} /> },
    { value: "rules", label: "Rules", content: <DatingRulesTab store={settings} data={data} tab={rulesTab} onTab={onRulesTab} onChanged={onChanged} /> },
    { value: "widgets", label: "Widgets", content: widgetsTab },
  ]

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <PageCover url={page?.coverUrl ?? null} />
      {/* Its own div, so the shell's table line under a header never matches it. */}
      <div className="relative shrink-0">
        <DashboardCardHeader className={cn("gap-1", page?.coverUrl && "border-b-transparent")}>
          <SidePanelCollapseButton side="left" label="Hide the page" />
          <div className="min-w-0 flex-1">
            <DatingTitle data={data} />
          </div>
          <TabbedMenu
            label="Dating settings"
            align="start"
            width="25rem"
            open={menu.open}
            onOpenChange={menu.onOpenChange}
            tab={menu.tab}
            onTabChange={menu.onTabChange}
            tabs={tabs}
          />
        </DashboardCardHeader>
      </div>

      <ScrollArea className="relative min-h-0 flex-1">
        <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)] pt-0")}>
          <DatingBlocksProvider value={blocks}>
            {page ? (
              <LockedPageContext.Provider value={lockedPage}>
                <SavingDocument
                  // A lock reads again from the start, so the editor and the
                  // lock always agree on what the page holds.
                  key={page.locked ? "locked" : "open"}
                  value={page.body}
                  locked={page.locked}
                  appBlocks={DATING_BLOCKS}
                  placeholder="Write something, or type / for blocks"
                  onSave={async (body) => {
                    onPageChange({ ...page, body })
                    try {
                      await saveDatingPage(body)
                    } catch (saveError) {
                      showErrorToast(datingErrorMessage(saveError))
                    }
                  }}
                />
              </LockedPageContext.Provider>
            ) : (
              <>
                {/* The sections stay reachable when the page could not be
                    read: the Dashboards block is their only way in. It is the
                    block's own card, so it follows Settings → Styling → Blocks
                    as the real one does, edge to edge and with its heading. */}
                <div className="mx-[calc(var(--panel-gutter,0px)*var(--shell-block-bleed,0)*-1)]">
                  <BlockCard editable={false} kind="dating-sections" title="Dashboards" icon={<LayoutDashboardIcon />}>
                    <DatingSectionsBlock />
                  </BlockCard>
                </div>
                {error ? <ErrorRow message={error} onRetry={onRetry} /> : null}
              </>
            )}
          </DatingBlocksProvider>
        </div>
      </ScrollArea>
    </div>
  )
}

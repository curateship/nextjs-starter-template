import * as React from "react"
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable"
import {
  GripVertical,
  PlusIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import {
  createShellId,
  DRAG_GRIP_CLASS,
  reorderByDrag,
  useCheckedAddress,
  useNavSensors,
  useSortableChip,
} from "@/components/settings/nav-editor-shared"
import { NavLinkDestinationCard } from "@/components/settings/nav-link-destination-card"
import { SettingsCogLinksDropdown } from "@/components/settings/settings-cog-links-dropdown"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  EditPopover,
  EditPopoverBody,
  EditPopoverFooter,
  EditPopoverHeader,
} from "@/components/ui/edit-popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { appActionFoldsOnPhone, type AppHeaderAction } from "@/lib/app-options"
import {
  isShellEntryNamed,
  isShellTopRightLink,
  renderShellIcon,
  settingsCogLinks,
  topRightBuiltInMeta,
  type ShellTopRightBuiltIn,
  type ShellTopRightAppAction,
  type ShellTopRightLink,
  type ShellTopRightNavigationItem,
} from "@/lib/custom-shell"
import { plural } from "@/lib/format/plural"

type TopRightSettingsProps = {
  /** The row being edited — the admin's own, or the one members get. */
  items: ShellTopRightNavigationItem[]
  onItemsChange: (items: ShellTopRightNavigationItem[]) => void
  onSaveConfig: () => Promise<boolean>
  /** The app-owned items this menu may contain, with their editor details. */
  appActions?: readonly AppHeaderAction[]
  /** The card containing the chips and reset action. */
  card: { storageId: string; title: string; description: string }
  /** What the Reset button does, and what it warns it will do. */
  reset: { label: string; description: string; onReset: () => void }
}

/**
 * The chip shell every row item wears, built-in and link alike — the same tile
 * the directory app's Navigation Links editor draws, so the two editors read
 * as the same control.
 */
const CHIP_CLASS =
  "w-fit max-w-full rounded-xl border border-zinc-200/40 bg-background py-1.5 pr-1.5 pl-1 transition-colors hover:border-zinc-300/40 dark:border-zinc-700/40"

/**
 * The dashed chip at the end of a row that adds a link (Tyler, 9 Nov 2026,
 * the Navigations redesign: "+ Add" drawn like an empty chip).
 */
export const ADD_CHIP_CLASS =
  "flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-background px-4 dark:border-zinc-600 text-sm text-muted-foreground transition-colors hover:border-muted-foreground/50 hover:text-foreground"

/**
 * One app-owned chip. A saved row whose control the app no longer offers draws
 * nothing: the row is kept in the saved order so the chip returns in its old
 * place if the app offers that control again.
 */
function AppActionChip({
  item,
  action,
  onVisibleChange,
  onFoldsOnPhoneChange,
}: {
  item: ShellTopRightAppAction
  action: AppHeaderAction | undefined
  onVisibleChange: (visible: boolean) => void
  onFoldsOnPhoneChange: (foldsOnPhone: boolean) => void
}) {
  if (!action) return null

  return (
    <SortableFixedChip
      item={item}
      meta={action}
      onVisibleChange={onVisibleChange}
      phone={
        action.phoneChoice
          ? {
              folds: appActionFoldsOnPhone(item, action),
              onChange: onFoldsOnPhoneChange,
            }
          : undefined
      }
    />
  )
}

function SortableFixedChip({
  item,
  meta,
  onVisibleChange,
  phone,
  cogLinks,
}: {
  item: ShellTopRightBuiltIn | ShellTopRightAppAction
  meta: { label: string; icon: AppHeaderAction["icon"] }
  onVisibleChange: (visible: boolean) => void
  /** Where it goes on a phone, for an app control that lets you choose. */
  phone?: { folds: boolean; onChange: (folds: boolean) => void }
  /**
   * The Settings chip only: its name opens the dropdown of links that sit
   * inside the header's cog.
   */
  cogLinks?: {
    links: readonly ShellTopRightLink[]
    onLinksChange: (links: ShellTopRightLink[]) => void
  }
}) {
  const Icon = meta.icon
  const chip = useSortableChip(item.id, meta.label)
  const name = (
    <>
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{meta.label}</span>
      {/* A switched-off built-in stays right here wearing this pill — that
          is how it comes back. Deleting is a links-only thing. */}
      {!item.visible ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          Hidden
        </span>
      ) : null}
      {cogLinks?.links.length ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {cogLinks.links.length} {plural(cogLinks.links.length, "link")}
        </span>
      ) : null}
    </>
  )

  return (
    <div {...chip} className={cn(CHIP_CLASS, chip.className)}>
      <div className="flex max-w-full items-center gap-1">
        <span className={DRAG_GRIP_CLASS} aria-hidden="true">
          <GripVertical className="h-4 w-4" />
        </span>
        {cogLinks ? (
          <SettingsCogLinksDropdown
            links={cogLinks.links}
            onLinksChange={cogLinks.onLinksChange}
            trigger={
              <Button
                type="button"
                variant="ghost"
                className="h-8 max-w-64 justify-start gap-2 px-1.5 text-sm font-medium"
                aria-label="Links inside Settings"
              >
                {name}
              </Button>
            }
          />
        ) : (
          <span className="flex h-8 max-w-56 items-center gap-2 px-1.5 text-sm font-medium">
            {name}
          </span>
        )}
        <Switch
          className="mx-1.5 shrink-0"
          checked={item.visible}
          onCheckedChange={onVisibleChange}
          aria-label={`Show ${meta.label}`}
        />
        {/* Says where the control sits on a phone and moves it on a press:
            in the header row, or folded into the three-dot dropdown. */}
        {phone ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 gap-1.5 text-muted-foreground"
                aria-label={`On a phone, ${meta.label} is in the ${phone.folds ? "dropdown" : "menu bar"}. Move it to the ${phone.folds ? "menu bar" : "dropdown"}.`}
                onClick={() => phone.onChange(!phone.folds)}
              >
                <SmartphoneIcon className="h-4 w-4" />
                {phone.folds ? "Dropdown" : "Menu bar"}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Where it goes on a phone. Press to move it to the{" "}
              {phone.folds ? "menu bar" : "dropdown"}.
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </div>
  )
}

/**
 * A link chip: name and icon (opening its editor), and a trash can. The
 * top-left shortcuts row reuses it, with `visibility` adding the same
 * show-or-hide checkbox a built-in wears.
 */
export function SortableLinkChip({
  item,
  dialogOpen,
  onDialogOpenChange,
  onChange,
  onDelete,
  onSaveConfig,
  linkNoun = "Menu link",
  dialogDescription = "Edit this top-right menu link.",
  visibility,
}: {
  item: Pick<ShellTopRightLink, "id" | "label" | "href" | "icon">
  dialogOpen: boolean
  onDialogOpenChange: (open: boolean) => void
  onChange: (patch: Partial<ShellTopRightLink>) => void
  onDelete: () => void
  onSaveConfig: () => Promise<boolean>
  linkNoun?: string
  dialogDescription?: string
  visibility?: { visible: boolean; onVisibleChange: (visible: boolean) => void }
}) {
  const labelInputRef = React.useRef<HTMLInputElement>(null)
  const nameRef = React.useRef<HTMLButtonElement>(null)
  const isNamed = isShellEntryNamed(item)
  const itemName = isNamed ? item.label : linkNoun.toLowerCase()
  const addressCheck = useCheckedAddress(item.href, isNamed)
  const chip = useSortableChip(item.id, itemName)

  return (
    <div {...chip} className={cn(CHIP_CLASS, chip.className)}>
      <div className="flex max-w-full items-center gap-1">
        <span className={DRAG_GRIP_CLASS} aria-hidden="true">
          <GripVertical className="h-4 w-4" />
        </span>
        <Button
          ref={nameRef}
          type="button"
          variant="ghost"
          onClick={() => onDialogOpenChange(true)}
          className="h-8 max-w-56 justify-start gap-2 px-1.5 text-sm font-medium"
          aria-label={`Edit settings for ${itemName}`}
        >
          <span className="shrink-0 text-muted-foreground">{renderShellIcon(item.icon, "h-4 w-4")}</span>
          {/* An unnamed link reads as a placeholder, the same muted grey an
              empty input uses — never as normal text. */}
          <span
            className={cn(
              "truncate",
              !isNamed && "font-normal text-muted-foreground"
            )}
          >
            {isNamed ? item.label : "Name this link"}
          </span>
          {visibility && !visibility.visible ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              Hidden
            </span>
          ) : null}
        </Button>
        {visibility ? (
          <Switch
            className="mx-1.5 shrink-0"
            checked={visibility.visible}
            onCheckedChange={visibility.onVisibleChange}
            aria-label={`Show ${itemName}`}
          />
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 text-muted-foreground hover:text-destructive"
          onClick={onDelete}
          aria-label={`Delete ${itemName}`}
        >
          <Trash2Icon className="h-4 w-4" />
        </Button>
      </div>

      <EditPopover
        open={dialogOpen}
        onOpenChange={(open) => {
          // Edits save as they are typed; closing flushes the last of them.
          if (!open) void onSaveConfig()
          onDialogOpenChange(open)
        }}
        anchorRef={nameRef}
        aria-label={isNamed ? item.label : linkNoun}
        // Opening a link that has no name yet drops the cursor straight in
        // the Label box so you can type. A named link keeps the normal focus,
        // since landing in a filled field invites a stray edit.
        onOpenAutoFocus={(event) => {
          if (isNamed) return
          event.preventDefault()
          labelInputRef.current?.focus()
        }}
      >
        <EditPopoverHeader
          title={isNamed ? item.label : linkNoun}
          description={dialogDescription}
        />
        <EditPopoverBody>
          <NavLinkDestinationCard
            linkNoun={linkNoun}
            icon={item.icon}
            label={item.label}
            href={item.href}
            onChange={onChange}
            labelInputRef={labelInputRef}
            addressCheck={addressCheck}
          />
        </EditPopoverBody>
        {/* Edits here save themselves as you type, so there is nothing for a
            Cancel to undo. It ends with a single Done, and the button that
            throws the link away sits hard left. */}
        <EditPopoverFooter>
          <Button
            type="button"
            variant="outline"
            className="mr-auto"
            onClick={() => {
              onDialogOpenChange(false)
              onDelete()
            }}
          >
            Delete link
          </Button>
          <Button
            type="button"
            onClick={async () => {
              // Flush any pending debounce, then close.
              await onSaveConfig()
              onDialogOpenChange(false)
            }}
          >
            Done
          </Button>
        </EditPopoverFooter>
      </EditPopover>
    </div>
  )
}

/**
 * One editor for both header rows — the admin's own and the members' — the same
 * way SidebarSettings serves both sidebars. The thing being edited is a
 * horizontal row of buttons, so the editor is a horizontal row of chips: drag
 * to reorder, a checkbox to switch a built-in off (it stays, wearing a "Hidden"
 * pill), a square + tile to add a link, and a trash can to delete one.
 */
export function TopRightSettings({
  items,
  onItemsChange,
  onSaveConfig,
  appActions = [],
  card,
  reset,
}: TopRightSettingsProps) {
  // Which link's editor is open. Held here rather than in the chips so the +
  // tile can open the editor of the link it has just made, ready to type in.
  const [openItemId, setOpenItemId] = React.useState<string | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(
    null
  )
  const [resetOpen, setResetOpen] = React.useState(false)
  const sensors = useNavSensors()

  const handleDragEnd = (event: DragEndEvent) => {
    const moved = reorderByDrag(items, items.map((item) => item.id), event)
    if (moved) onItemsChange(moved)
  }

  const handleAddLink = () => {
    // Blank like a new sidebar link: it stays out of the header until it has a
    // name and an address, so nothing half-made ever ships to the row.
    const link: ShellTopRightLink = {
      type: "link",
      id: createShellId("top-right-link"),
      label: "",
      href: "",
      icon: "appWindow",
    }

    // The editor opens on the same click that makes the link.
    setOpenItemId(link.id)
    onItemsChange([...items, link])
  }

  const handleLinkChange = (
    linkId: string,
    patch: Partial<ShellTopRightLink>
  ) => {
    onItemsChange(
      items.map((item) =>
        isShellTopRightLink(item) && item.id === linkId
          ? { ...item, ...patch }
          : item
      )
    )
  }

  const handleVisibleChange = (builtInId: string, visible: boolean) => {
    onItemsChange(
      items.map((item) =>
        item.type !== "link" && item.id === builtInId
          ? { ...item, visible }
          : item
      )
    )
  }

  const handleFoldsOnPhoneChange = (actionId: string, foldsOnPhone: boolean) => {
    onItemsChange(
      items.map((item) =>
        item.type === "app" && item.id === actionId
          ? { ...item, foldsOnPhone }
          : item
      )
    )
  }

  // The links inside the Settings cog live on the cog's own item, so every
  // change to them rewrites that one item's list.
  const cogLinks = settingsCogLinks(items)
  const setCogLinks = (links: ShellTopRightLink[]) => {
    onItemsChange(
      items.map((item) =>
        item.type === "builtIn" && item.id === "settings"
          ? { ...item, links }
          : item
      )
    )
  }

  // Looked up live when the dialog renders, so it can never name a link that
  // has already been deleted.
  const pendingDeleteLink =
    items.find(
      (item): item is ShellTopRightLink =>
        isShellTopRightLink(item) && item.id === pendingDeleteId
    ) ?? null

  return (
    <>
      <CollapsibleSettingsCard
        storageId={card.storageId}
        title={card.title}
        description={card.description}
        action={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            aria-label={reset.label}
            onClick={() => setResetOpen(true)}
          >
            <RotateCcwIcon className="h-4 w-4" />
            Reset
          </Button>
        }
      >
        {/* A stable id keeps the server and browser renders in step, so the
            chips do not jump on the first paint the way an id mismatch makes
            dnd-kit re-mount them. */}
        <DndContext
          id={`custom-shell-top-right-${card.storageId}`}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          {/* The horizontal strategy translates the neighbours out of the way
              without the scale transform the grid strategy applies — scaling
              is what squashed the chips mid-drag. */}
          <SortableContext
            items={items.map((item) => item.id)}
            strategy={horizontalListSortingStrategy}
          >
            <div className="flex flex-wrap items-center gap-2">
              {items.map((item) =>
                isShellTopRightLink(item) ? (
                  <SortableLinkChip
                    key={item.id}
                    item={item}
                    dialogOpen={openItemId === item.id}
                    onDialogOpenChange={(open) =>
                      setOpenItemId(open ? item.id : null)
                    }
                    onChange={(patch) => handleLinkChange(item.id, patch)}
                    onDelete={() => setPendingDeleteId(item.id)}
                    onSaveConfig={onSaveConfig}
                  />
                ) : item.type === "app" ? (
                  <AppActionChip
                    key={item.id}
                    item={item}
                    action={appActions.find(
                      (action) => action.id === item.id
                    )}
                    onVisibleChange={(visible) =>
                      handleVisibleChange(item.id, visible)
                    }
                    onFoldsOnPhoneChange={(foldsOnPhone) =>
                      handleFoldsOnPhoneChange(item.id, foldsOnPhone)
                    }
                  />
                ) : (
                  <SortableFixedChip
                    key={item.id}
                    item={item}
                    meta={topRightBuiltInMeta[item.id]}
                    onVisibleChange={(visible) =>
                      handleVisibleChange(item.id, visible)
                    }
                    cogLinks={
                      item.id === "settings"
                        ? { links: cogLinks, onLinksChange: setCogLinks }
                        : undefined
                    }
                  />
                )
              )}
              {/* A square tile rather than a labelled button: it sits in the
                  row it adds to, drawn like an empty slot at chip height. */}
              <button
                type="button"
                onClick={handleAddLink}
                className={ADD_CHIP_CLASS}
                aria-label="Add link"
              >
                <PlusIcon className="h-4 w-4" />
                Add
              </button>
            </div>
          </SortableContext>
        </DndContext>
      </CollapsibleSettingsCard>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset this menu?"
        description={reset.description}
        confirmLabel={reset.label}
        onConfirm={() => {
          setResetOpen(false)
          reset.onReset()
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteLink)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null)
        }}
        title="Delete this link?"
        description={describeLinkDelete(pendingDeleteLink)}
        confirmLabel="Delete link"
        onConfirm={() => {
          if (!pendingDeleteLink) return
          setPendingDeleteId(null)
          onItemsChange(items.filter((item) => item.id !== pendingDeleteLink.id))
        }}
      />
    </>
  )
}

function describeLinkDelete(link: ShellTopRightLink | null) {
  // A link you never named has nothing to quote, so it is described rather
  // than shown as an empty pair of quotes.
  const name =
    link && isShellEntryNamed(link)
      ? `"${link.label.trim()}"`
      : "This unnamed link"

  return `${name} will be removed from the top right menu. This cannot be undone.`
}

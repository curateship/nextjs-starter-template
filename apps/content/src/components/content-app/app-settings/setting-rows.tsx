import * as React from "react"
import { CheckIcon } from "lucide-react"

import type { SettingAsk } from "@/components/content-app/app-settings/open-setting"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { BoxDropdown } from "@/components/shared/property-rows"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { LoadingRow } from "@/components/ui/loading-row"
import { settingPlace, type AppSetting } from "@/lib/content-app/app-settings"

/**
 * The rows of Content's own settings in a left ⋮, as Trade's are (Tyler, 1 Jan
 * 2027: "Simple fields in the 3 dot dropdown does not need open its own panel.
 * Those are reserved for settings with a lot of options"). One choice or one
 * thing to type drops a small box from its row. A setting with many parts
 * opens in the ⋮'s own box under a back arrow.
 */

/** What a row shows while its setting is read, or when it could not be. */
export type RowValue = { value: string; empty?: boolean } | { reading: true } | { failed: () => void }

function valueOf(row: RowValue): { value: string; empty?: boolean; onRetry?: () => void; unread: boolean } {
  if ("reading" in row) return { value: "Reading…", empty: true, unread: true }
  if ("failed" in row) return { value: "Try again", empty: true, onRetry: row.failed, unread: true }
  return { ...row, unread: false }
}

/** Which small box is open, held by the ⋮ so a link elsewhere can open one. */
type Boxed = { open: boolean; onOpenChange: (open: boolean) => void }

/** One of a few answers, picked from a small dropdown. An answer that can't be picked says why in its words. */
export function SettingChoiceRow<Value extends string>({
  setting,
  icon,
  row,
  options,
  selected,
  open,
  onOpenChange,
  onPick,
  note,
}: {
  setting: AppSetting
  icon: React.ReactNode
  row: RowValue
  options: readonly { value: Value; label: string; disabled?: boolean }[]
  selected: Value | null
  onPick: (value: Value) => void
  /** Under the answers, such as why the one picked is not the one in use. */
  note?: React.ReactNode
} & Boxed) {
  const { value, empty, onRetry, unread } = valueOf(row)
  const label = settingPlace(setting).name
  if (unread) return <MenuRow icon={icon} label={label} value={value} empty aria-disabled={!onRetry || undefined} onClick={onRetry} />
  return (
    // Not modal, or a small box another row has open would never hear the click and would stay open behind this one.
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <MenuRow icon={icon} label={label} value={value} empty={empty} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="w-max max-w-[min(20rem,calc(100vw-2rem))] min-w-40">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} disabled={option.disabled} onSelect={() => (option.value === selected ? undefined : onPick(option.value))}>
            <span className="min-w-0 wrap-break-word">{option.label}</span>
            {option.value === selected ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
          </DropdownMenuItem>
        ))}
        {note ? <p className="border-t px-2 py-2 text-xs text-muted-foreground">{note}</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** One thing to type, in a small box that drops from its row, as a record's Name does. */
export function SettingBoxRow({
  setting,
  icon,
  row,
  open,
  onOpenChange,
  children,
}: {
  setting: AppSetting
  icon: React.ReactNode
  row: RowValue
  children: React.ReactNode
} & Boxed) {
  const { value, empty, onRetry, unread } = valueOf(row)
  const label = settingPlace(setting).name
  if (unread) return <MenuRow icon={icon} label={label} value={value} empty aria-disabled={!onRetry || undefined} onClick={onRetry} />
  return (
    <BoxDropdown label={label} align="end" open={open} onOpenChange={onOpenChange} trigger={() => <MenuRow icon={icon} label={label} value={value} empty={empty} />}>
      {children}
    </BoxDropdown>
  )
}

/** What a setting's view is drawn with: its name, the "i" after it, and the way back. */
export type SettingFrame = Pick<React.ComponentProps<typeof DropdownView>, "title" | "tip" | "flush" | "onLeave">

/**
 * A setting with many parts, opened in the ⋮'s own box. Its body is fetched as it opens.
 *
 * A body with buttons at its foot is handed the frame instead (`children` as a function) and draws the
 * `DropdownView` itself, so the buttons go in the view's grey `footer` and stay in sight while the body scrolls
 * (Tyler, 1 Jan 2027, of Claude's Make a key: "make sure bottom buttons in the 3 dot dropdown are in the footer").
 */
export function SettingViewRow({
  setting,
  icon,
  tip,
  flush = false,
  onLeave,
  children,
}: {
  setting: AppSetting
  icon: React.ReactNode
  /** What it is for, behind the "i" after its name. */
  tip?: React.ReactNode
  /** For a body of folds, which run edge to edge. */
  flush?: boolean
  /** Told as it is left, on top of going back. */
  onLeave?: () => void
  children: React.ReactNode | ((frame: SettingFrame) => React.ReactNode)
}) {
  const { name } = settingPlace(setting)
  return (
    <MenuViewRow
      id={setting}
      icon={icon}
      label={name}
      view={(leave) => {
        const frame: SettingFrame = {
          title: name,
          tip,
          flush,
          onLeave: () => {
            onLeave?.()
            leave()
          },
        }
        const reading = <LoadingRow label={`Reading ${name}`} />
        return typeof children === "function" ? (
          <React.Suspense fallback={<DropdownView {...frame}>{reading}</DropdownView>}>{children(frame)}</React.Suspense>
        ) : (
          <DropdownView {...frame}>
            <React.Suspense fallback={reading}>{children}</React.Suspense>
          </DropdownView>
        )
      }}
    />
  )
}

/**
 * What the ⋮ was asked to open on, for the rows inside it: the fold to unfold,
 * the view to show, and the small box to drop.
 */
export function useSettingAsked(ask: SettingAsk | null, onAsked: () => void, boxes: readonly AppSetting[]) {
  const show = React.useContext(MenuViewsContext)?.show
  // Taken as it arrives, and kept after the page has let go of it: a closing ⋮ keeps its rows for a moment.
  const [last, setLast] = React.useState<SettingAsk | null>(null)
  const [box, setBox] = React.useState<AppSetting | null>(null)
  if (ask && ask !== last) {
    setLast(ask)
    setBox(boxes.includes(ask.setting) ? ask.setting : null)
  }
  const setting = ask?.setting
  const boxed = setting !== undefined && boxes.includes(setting)
  React.useEffect(() => {
    if (!setting) return
    show?.(boxed ? null : setting)
    onAsked()
  }, [setting, boxed, show, onAsked])
  return {
    last,
    /** Forgets why Google's sign-in failed, once it was read. */
    forget: React.useCallback(() => setLast((was) => (was ? { setting: was.setting } : was)), []),
    boxOf: (id: AppSetting): Boxed => ({ open: box === id, onOpenChange: (open) => setBox(open ? id : null) }),
  }
}

import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { addDatingApp } from "@/lib/api/dating/apps"
import { makePairCode } from "@/lib/api/dating/phone"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { leadAppCounts, type FoundInMessages, type LeadView } from "@/lib/dating/leads"
import { appName, type DatingApp } from "@/lib/dating/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import { keepFocusOnWhatOpened } from "./keep-focus"
import { appNames, appWhyNot, type AppOnDashboard } from "./phone-apps"
import { PairingSteps } from "./phone-panel"

/**
 * The member's apps on the Dating dashboard (Tyler, 23 Dec 2026, who picked
 * one dashboard for every app): the left panel's title, the middle header's
 * tabs, the menu a button drops when it has to be told which app, and Add an
 * app.
 */

/** The left panel header's title: Dating, and the apps set up under it (Tyler, 23 Dec 2026: "\"Dating\" and the apps"). */
export function DatingTitle({ data }: { data: DatingDashboard }) {
  return (
    <span className="grid min-w-0 px-1 leading-tight">
      <span className="truncate text-[0.891rem] font-medium">Dating</span>
      <span className="truncate text-xs text-muted-foreground">{appNames(data.apps.map((item) => item.app)) || "No app yet"}</span>
    </span>
  )
}

const ALL = "all"

type AppTabsProps = {
  data: DatingDashboard
  view: LeadView
  /** What a search found in the messages, so a tab counts the rows it shows. */
  found: FoundInMessages
  /** Undefined is All. */
  onPick: (app: DatingApp | undefined) => void
}

/** All, then one tab per app (Tyler, 23 Dec 2026: "the first tab still needs to be an "All" tab"). A tab narrows the one list and carries how many of its leads are the app's. */
function AppTabList({ data, view, found, onPick }: AppTabsProps) {
  const counts = leadAppCounts(data.leads, view, found)
  const tab = (value: DatingApp | typeof ALL, label: string) => ({ value, label, count: counts[value], ariaLabel: `${label}, ${counts[value]}` })
  return (
    <DashboardTabs
      value={view.app ?? ALL}
      onValueChange={(next) => onPick(next === ALL ? undefined : (next as DatingApp))}
      tabs={[tab(ALL, "All"), ...data.apps.map((item) => tab(item.app, appName(item.app)))]}
    />
  )
}

/**
 * The apps' tabs at the start of the middle header. They take the place of
 * the section's icon and name, as the shell's rule has it for a middle header
 * with tabs (`MiddleHeading`); the left Dashboards row says which section
 * shows. With one app All and the app would be the same list, so `fallback`,
 * the icon and name, shows instead. In a narrow list, such as a phone's, the
 * search box and buttons leave them no room, and `AppTabsRow` has them.
 */
export function AppTabs({ fallback, ...props }: AppTabsProps & { fallback: React.ReactNode }) {
  if (props.data.apps.length < 2) return fallback
  return (
    <>
      <PanelReopenButton side="left" label="Show the page" />
      <div className="hidden min-w-0 flex-1 self-stretch @2xl/list:flex">
        <AppTabList {...props} />
      </div>
    </>
  )
}

/** The same tabs in a row of their own under a narrow list's header. */
export function AppTabsRow(props: AppTabsProps) {
  if (props.data.apps.length < 2) return null
  return (
    <DashboardCardHeader className="@2xl/list:hidden">
      <AppTabList {...props} />
    </DashboardCardHeader>
  )
}

/**
 * A button that works one app: Start swiping, and Today's Profiles and Chats.
 * With one app to pick from a click acts at once. With more it drops a small
 * menu with a row per app (Tyler, 23 Dec 2026: "A small menu to pick"), and
 * a row says why its app cannot work now.
 */
export function AppPicker({
  label,
  data,
  apps,
  onPick,
  children,
}: {
  /** What the menu is for, read out by screen readers. */
  label: string
  data: DatingDashboard
  apps: AppOnDashboard[]
  onPick: (app: DatingApp) => void
  /** The button. `onClick` is set when a click acts at once. */
  children: (onClick?: () => void) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  if (apps.length === 1) return children(() => onPick(apps[0].app))
  return (
    <FoldingMenu label={label} fit open={open} onOpenChange={setOpen} onCloseAutoFocus={keepFocusOnWhatOpened} trigger={children()}>
      {apps.map((item) => {
        const why = appWhyNot(data, item)
        return (
          <MenuAction
            key={item.app}
            icon={null}
            onClick={() => {
              setOpen(false)
              onPick(item.app)
            }}
          >
            {appName(item.app)}
            {why ? <span className="ml-auto pl-6 text-muted-foreground">{why}</span> : null}
          </MenuAction>
        )
      })}
    </FoldingMenu>
  )
}

/**
 * Add an app: which one, then the pair code for its phone. It offers only the
 * apps not set up yet, one account each, and asks for no name. The app starts
 * with a copy of the oldest app's Rules.
 */
export function AddAppDialog({
  open,
  choices,
  setUp,
  onClose,
  onAdded,
}: {
  open: boolean
  /** The apps not set up yet. */
  choices: DatingApp[]
  /** The apps set up already: the new one starts with the Rules of the one added first. */
  setUp: DatingApp[]
  onClose: () => void
  /** The app is set up and its code shows. */
  onAdded: () => void
}) {
  const id = React.useId()
  const [picked, setPicked] = React.useState<DatingApp | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [made, setMade] = React.useState<{ app: DatingApp; code: string; expiresAt: Date } | null>(null)
  const app = picked && choices.includes(picked) ? picked : choices[0]

  // Each opening starts fresh.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setPicked(null)
      setMade(null)
    }
  }

  /** Shows the code this makes: the new app's first one, or another once that has expired. */
  async function show(make: () => Promise<NonNullable<typeof made>>) {
    setBusy(true)
    dismissErrorToast()
    try {
      setMade(await make())
      onAdded()
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open={open} dirty={false} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{made ? `Pair a phone for ${appName(made.app)}` : "Add an app"}</DialogTitle>
            <DialogDescription>
              {made
                ? `${appName(made.app)} is on your dashboard. Pair its phone now, or later from the Phone panel.`
                : setUp.length
                  ? `Its leads join your list. What you typed under You is used there too, and its Rules start as a copy of ${setUp.length === 1 ? `${appName(setUp[0])}'s` : "those of the app you added first"}.`
                  : "Its leads come into your list once a phone is paired."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {made ? (
              <div className="text-sm">
                <PairingSteps code={made} busy={busy} onNew={() => void show(async () => ({ app: made.app, ...(await makePairCode(made.app)) }))} />
              </div>
            ) : (
              <Card size="sm">
                <CardHeader>
                  <CardTitle>App</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <FieldLabel htmlFor={`${id}-app`}>Which app</FieldLabel>
                  <Select value={app} disabled={busy} onValueChange={(next) => setPicked(next as DatingApp)}>
                    <SelectTrigger id={`${id}-app`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {choices.map((item) => (
                        <SelectItem key={item} value={item}>
                          {appName(item)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>
            )}
          </DialogBody>
          <DialogFooter>
            {made ? (
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="button" disabled={busy} onClick={() => void show(async () => ({ app, ...(await addDatingApp(app)) }))}>
                  {busy ? <Loader2Icon className="animate-spin" /> : null}
                  Add app
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

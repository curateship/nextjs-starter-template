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
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { leadAppCounts, type LeadView } from "@/lib/dating/leads"
import { DATING_APP_WORDS, type DatingApp } from "@/lib/dating/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import { keepFocusOnWhatOpened } from "./keep-focus"
import { appNames, appWhyNot, type AppOnDashboard } from "./phone-apps"
import { PairingSteps } from "./phone-panel"

/**
 * The member's apps on the Dating dashboard (Tyler, 23 Dec 2026, who picked
 * one dashboard for every app): the left panel's title, the middle header's
 * tabs, an app's small mark, the menu a button drops when it has to be told
 * which app, and Add an app.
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

/** An app's letter, small and grey, where its name has no room. No box around it: at the left panel's narrowest that cut "Your call" short. */
export function AppMark({ app }: { app: DatingApp }) {
  return (
    <span className="shrink-0 text-center text-[0.625rem] leading-none font-medium text-muted-foreground">
      <span aria-hidden>{DATING_APP_WORDS[app].letter}</span>
      <span className="sr-only">{DATING_APP_WORDS[app].name}</span>
    </span>
  )
}

const ALL = "all"

type AppTabsProps = {
  data: DatingDashboard
  view: LeadView
  /** Undefined is All. */
  onPick: (app: DatingApp | undefined) => void
}

/** All, then one tab per app (Tyler, 23 Dec 2026: "the first tab still needs to be an "All" tab"). A tab narrows the one list and carries how many of its leads are the app's. */
function AppTabList({ data, view, onPick }: AppTabsProps) {
  const counts = leadAppCounts(data.leads, view)
  const tab = (value: DatingApp | typeof ALL, label: string) => ({ value, label, count: counts[value], ariaLabel: `${label}, ${counts[value]}` })
  return (
    <DashboardTabs
      value={view.app ?? ALL}
      onValueChange={(next) => onPick(next === ALL ? undefined : (next as DatingApp))}
      tabs={[tab(ALL, "All"), ...data.apps.map((item) => tab(item.app, DATING_APP_WORDS[item.app].name))]}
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
            {DATING_APP_WORDS[item.app].name}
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

  async function add() {
    setBusy(true)
    dismissErrorToast()
    try {
      setMade({ app, ...(await addDatingApp(app)) })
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
            <DialogTitle>{made ? `Pair a phone for ${DATING_APP_WORDS[made.app].name}` : "Add an app"}</DialogTitle>
            <DialogDescription>
              {made
                ? `${DATING_APP_WORDS[made.app].name} is on your dashboard. Pair its phone now, or later from the Phone panel.`
                : setUp.length
                  ? `Its leads join your list. What you typed under You is used there too, and its Rules start as a copy of ${setUp.length === 1 ? `${DATING_APP_WORDS[setUp[0]].name}'s` : "those of the app you added first"}.`
                  : "Its leads come into your list once a phone is paired."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {made ? (
              <div className="text-sm">
                <PairingSteps code={made} />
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
                          {DATING_APP_WORDS[item].name}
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
                <Button type="button" disabled={busy} onClick={() => void add()}>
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

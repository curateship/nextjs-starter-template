import { Loader2Icon, PlayIcon, PlusIcon, SquareIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { startSwiping, stopSwiping } from "@/lib/api/dating/dashboard"
import { appName, type DatingApp } from "@/lib/dating/options"

import { AppPicker } from "./apps"
import { ADD_APP_ROW } from "./apps-menu"
import { phoneOf, type AppOnDashboard } from "./phone-apps"
import { useDating, type Dating } from "./use-dating"
import { ABOUT_ME_ROW, LOOKING_FOR_ROW } from "./you-tab"

/**
 * What a click on Start swiping does on one app (part 51 of "Polish/01"): it
 * starts, or the one dropdown at the button says what is missing, with a
 * button that opens the right place. Nothing swipes with Looking for empty,
 * and an empty About me only warns (part 17 of "features/10").
 */
function startAction(dating: Dating, app: DatingApp): RecordAction {
  const { data, act, openMenu, openPhones } = dating
  const begin = () => void act("loop", () => startSwiping(app))
  const base = { tick: "start", label: "Start swiping", icon: PlayIcon }
  const on = data.apps.find((item) => item.app === app)
  const missing = (title: string, description: string, confirmLabel: string, go: () => void) => ({
    ...base,
    view: ({ back, onLeave, onClose }: ActionView) => (
      <QuestionView
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive={false}
        back={back}
        onLeave={onLeave}
        onConfirm={() => {
          onClose()
          go()
        }}
      />
    ),
  })
  if (!on || !phoneOf(data, on)) return missing("Pair a phone first", `${appName(app)} swipes on a phone you pair with Date.`, "Pair a phone", openPhones)
  if (!data.filledIn.lookingFor) return missing("Fill in Looking for first", "The AI swipes by what you are looking for, and it is empty.", "Fill it in", () => openMenu("you", LOOKING_FOR_ROW))
  if (data.filledIn.aboutMe) return { ...base, act: begin }
  return {
    ...base,
    view: ({ back, onLeave, onClose }) => (
      <DropdownView
        title="About me is empty"
        back={back}
        onLeave={onLeave}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onClose()
                begin()
              }}
            >
              Start anyway
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onClose()
                openMenu("you", ABOUT_ME_ROW)
              }}
            >
              Fill it in
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">The AI never makes up a fact about you, so it will stop and ask you for each one a reply needs. You can fill in About me first, or start now.</p>
      </DropdownView>
    ),
  }
}

/**
 * The list's one main button (Tyler, 18 Nov 2026: "move the start swiping
 * button here"). It starts the app whose tab shows, or drops a menu to pick
 * one. While any app swipes, or one out of likes is due to swipe again by
 * itself, it is Stop swiping, which stops whatever runs.
 */
export function StartSwiping({ apps, app }: { /** The tab's app, or all of them. */ apps: AppOnDashboard[]; app: DatingApp | undefined }) {
  const dating = useDating()
  const { data, busy, act, openMenu } = dating
  const { start, asked } = useRowActions()
  const working = busy === "loop"
  const spinner = <Loader2Icon className="animate-spin" />
  // In a narrow header the words drop and the icon stays, as Filter's do.
  const words = (text: string) => <span className="@max-3xl:sr-only">{text}</span>
  if (!apps.length) {
    return (
      <DashboardToolbarButton type="button" onClick={() => openMenu("settings", ADD_APP_ROW)}>
        <PlusIcon />
        {words("Add an app")}
      </DashboardToolbarButton>
    )
  }
  if (apps.some((item) => item.running || item.swipesAgain)) {
    return (
      <DashboardToolbarButton type="button" disabled={working} onClick={() => void act("loop", () => stopSwiping(app ?? null))}>
        {working ? spinner : <SquareIcon />}
        {words("Stop swiping")}
      </DashboardToolbarButton>
    )
  }
  return (
    <>
      <AppPicker label="Start swiping, on which app" data={data} apps={apps} onPick={(picked) => start(startAction(dating, picked))}>
        {(onClick) => (
          <DashboardToolbarButton type="button" disabled={working} onClick={onClick}>
            {working ? spinner : <PlayIcon />}
            {words("Start swiping")}
          </DashboardToolbarButton>
        )}
      </AppPicker>
      {asked}
    </>
  )
}

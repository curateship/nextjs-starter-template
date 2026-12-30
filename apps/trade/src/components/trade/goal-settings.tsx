import * as React from "react"

import { useTradePageTitle } from "@/app/page-title"
import { GoalFields } from "@/components/trade/goal-fields"
import { useTradeSettingsBootstrap } from "@/components/trade/trade-settings-context"
import { useGoal } from "@/components/trade/use-goal"
import { Card, CardContent, CardFooter, CardGroup } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { getGoalLoadErrorMessage, loadGoalWallets } from "@/lib/api/trade/goal"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { Goal } from "@/lib/trade/goal"

/**
 * The Goals tab: one switch, one choice, one number.
 *
 * The card is built the way a Trading rules card is — the switch to the left
 * of the title, and everything there is to set in the strip along the bottom,
 * shown only while the goal is on. Under the strip is what the goal means in
 * dollars today, so nobody has to work a percent of their own wallets out in
 * their head.
 */
export default function GoalSettings() {
  useTradePageTitle("Settings")
  const bootstrap = useTradeSettingsBootstrap()
  const goal = bootstrap?.goal ?? null
  const [walletsWorth, setWalletsWorth] = React.useState<number | null>()

  // The saved goal rides the page in. Asking the exchanges what the wallets
  // are worth is the slow half, so it happens after the panel is drawn and
  // fills in the line under the number when it lands. It is asked whether the
  // goal is on or off: somebody switching one on wants to see what a percent
  // of their own wallets comes to, and that answer is held for a minute.
  React.useEffect(() => {
    let stopped = false
    loadGoalWallets()
      .then((read) => {
        if (!stopped) setWalletsWorth(read.walletsWorth)
      })
      .catch((error: unknown) => {
        if (!stopped) setWalletsWorth(null)
        showErrorToast(getGoalLoadErrorMessage(error))
      })
    return () => {
      stopped = true
    }
  }, [])

  if (goal === null) {
    return (
      <Card>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Your goal could not be loaded.
          </p>
        </CardContent>
      </Card>
    )
  }

  return <GoalCard initial={goal} walletsWorth={walletsWorth} />
}

function GoalCard({
  initial,
  walletsWorth,
}: {
  initial: Goal
  walletsWorth: number | null | undefined
}) {
  const { goal, setGoal } = useGoal(initial)

  return (
    <CardGroup>
      <Card>
        <CardContent className="flex items-start gap-4">
          <Switch
            id="goal-on"
            checked={goal.on}
            aria-label="Daily goal"
            className="mt-0.5"
            onCheckedChange={(on) => setGoal({ on })}
          />
          <div className="grid min-w-0 gap-1">
            <label
              htmlFor="goal-on"
              className="font-heading text-base font-medium"
            >
              Daily goal
            </label>
            <p className="max-w-2xl text-sm text-muted-foreground">
              How much you are trying to make in a day. It shows in the top
              right of every page as what you have made today and today&apos;s
              target. It never stops an order.
            </p>
          </div>
        </CardContent>
        {goal.on ? (
          <CardFooter className="grid gap-3">
            {/* Indented by the switch's width and the gap, so the first box
                starts under the first letter of the title. */}
            <div className="grid gap-3 pl-15">
              <GoalFields
                goal={goal}
                walletsWorth={walletsWorth}
                onChange={setGoal}
              />
            </div>
          </CardFooter>
        ) : null}
      </Card>
    </CardGroup>
  )
}

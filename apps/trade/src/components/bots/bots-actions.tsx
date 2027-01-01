import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CandlestickChartIcon,
  CopyIcon,
  PauseIcon,
  PinIcon,
  PlayIcon,
  SquareIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react"

import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { AskView } from "@/components/trade/ask-view"
import type { FlowRunReport } from "@/lib/api/trade/flow-runs"
import { pauseFlow, stopFlow } from "@/lib/api/trade/flow-trading"
import { getRecipe, getRecipeErrorMessage, runRecipe } from "@/lib/api/trade/recipes"
import { formatDateTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Everything that can be done to a recipe, a backtest and a bot, each list
 * once. A record's footer, its row's bin and a right-click on its row all draw
 * the same one, so they can't come to offer different things.
 */

/** Delete, asked where it was clicked and naming what goes. */
export function deleteAction({
  title,
  description,
  refusal,
  onDelete,
}: {
  title: string
  description: string
  /** Why it can't go yet, said instead of asking. */
  refusal?: string
  onDelete: () => Promise<void>
}): RecordAction {
  return {
    tick: "delete",
    label: "Delete",
    icon: Trash2Icon,
    destructive: true,
    refusal,
    view: (dropdown) => (
      <AskView
        dropdown={dropdown}
        title={title}
        description={description}
        confirmLabel="Delete"
        onConfirm={onDelete}
      />
    ),
  }
}

export const RECIPE_GOES =
  "Its canvas goes with it. Its backtests and bots stay. A recipe with a bot still switched on cannot be deleted: stop the bot first."
export const BACKTEST_GOES = "Its trades and its chart go with it. This cannot be undone."
export const BOT_GOES =
  "What it was set up to do, what it was waiting on and which orders it sent all go. The trades themselves stay, because they are made of fills, which are kept forever, but they stop being tied to the run that made them."

export function recipeActions({
  name,
  busy,
  onOpenCanvas,
  onDuplicate,
  onDelete,
}: {
  name: string
  busy: boolean
  /** Left out on the canvas itself. */
  onOpenCanvas?: () => void
  onDuplicate: () => void
  onDelete: () => Promise<void>
}): RecordAction[] {
  return [
    ...(onOpenCanvas
      ? [
          {
            tick: "canvas",
            label: "Open canvas",
            short: "Canvas",
            icon: WorkflowIcon,
            primary: true,
            act: onOpenCanvas,
          } satisfies RecordAction,
        ]
      : []),
    { tick: "duplicate", label: "Duplicate", icon: CopyIcon, busy, act: onDuplicate },
    deleteAction({ title: `Delete ${name}?`, description: RECIPE_GOES, onDelete }),
  ]
}

export function backtestActions({
  run,
  name,
  stop,
  onOpenChart,
  onOpenCanvas,
  onPin,
  onArchive,
  onDelete,
}: {
  run: { pinned: boolean; archived: boolean }
  name: string
  /** Only while it still runs and its chart is open. */
  stop?: { busy: boolean; onStop: () => void }
  /** Left out where the chart is open already. */
  onOpenChart?: () => void
  onOpenCanvas: () => void
  onPin: () => void
  onArchive: () => void
  onDelete: () => Promise<void>
}): RecordAction[] {
  return [
    ...(stop
      ? [
          {
            tick: "stop",
            label: "Stop",
            icon: SquareIcon,
            pinned: true,
            busy: stop.busy,
            view: (dropdown) => (
              <AskView
                dropdown={dropdown}
                title={`Stop ${name}?`}
                description="The coins it has not reached yet are left untested. What it has worked out so far stays."
                confirmLabel="Stop"
                destructive={false}
                onConfirm={async () => stop.onStop()}
              />
            ),
          } satisfies RecordAction,
        ]
      : []),
    ...(onOpenChart
      ? [
          {
            tick: "chart",
            label: "Open chart",
            short: "Chart",
            icon: CandlestickChartIcon,
            primary: true,
            act: onOpenChart,
          } satisfies RecordAction,
        ]
      : []),
    { tick: "canvas", label: "Open canvas", short: "Canvas", icon: WorkflowIcon, act: onOpenCanvas },
    { tick: "pin", label: run.pinned ? "Unpin" : "Pin to top", short: run.pinned ? "Unpin" : "Pin", icon: PinIcon, act: onPin },
    {
      tick: "archive",
      label: run.archived ? "Bring back" : "Archive",
      icon: run.archived ? ArchiveRestoreIcon : ArchiveIcon,
      act: onArchive,
    },
    deleteAction({ title: `Delete ${name}?`, description: BACKTEST_GOES, onDelete }),
  ]
}

/** Why a bot still switched on is never deleted. */
export const BOT_STILL_ON = "Stop this bot first. A bot still switched on holds its wallet, so it is never deleted."

type Act = (work: () => Promise<boolean | void>) => Promise<boolean>

/**
 * Run again's question, which says when the recipe changed after this bot
 * stopped. It can't be answered before the recipe has been read.
 */
function RunAgainView({
  dropdown,
  head,
  act,
  onRunAgain,
}: {
  dropdown: ActionView
  head: FlowRunReport["head"]
  act: Act
  onRunAgain: (runId: string) => void
}) {
  const { data: recipe, error } = useLoad(() => getRecipe(head.automationId), getRecipeErrorMessage)
  const changed = recipe && head.stoppedAt !== null && Date.parse(recipe.updated_at) > head.stoppedAt
  return (
    <AskView
      dropdown={dropdown}
      title={`Run ${head.automationName} again?`}
      description={`Starts the recipe as it is today, not as it was when this run began. Uses ${head.walletLabel} with ${head.real ? "real" : "practice"} money.${
        changed ? ` Recipe last changed ${formatDateTime(new Date(recipe.updated_at))}.` : ""
      }`}
      confirmLabel="Run again"
      destructive={false}
      disabled={!recipe}
      onConfirm={() =>
        act(async () => {
          const result = await runRecipe(head.automationId, crypto.randomUUID(), undefined, head.id)
          if (!result.started || !result.runId) {
            showErrorToast(result.summary)
            return false
          }
          onRunAgain(result.runId)
        })
      }
    >
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </AskView>
  )
}

export function botActions({
  head,
  busy,
  act,
  onPaused,
  onRefresh,
  onRunAgain,
  onOpenCanvas,
  onDelete,
}: {
  head: FlowRunReport["head"]
  busy: boolean
  /** Runs one change at a time and says why one failed. Answers whether it went through. */
  act: Act
  /** Draws the pause before the server answers. */
  onPaused?: (paused: boolean) => void
  onRefresh: () => Promise<void>
  /** Opens the new run that Run again started. */
  onRunAgain: (runId: string) => void
  onOpenCanvas: () => void
  onDelete: () => Promise<void>
}): RecordAction[] {
  const pause = () =>
    void act(async () => {
      onPaused?.(!head.paused)
      try {
        await pauseFlow(head.automationId, !head.paused)
      } catch (error) {
        onPaused?.(head.paused)
        throw error
      }
      await onRefresh()
    })
  return [
    ...(head.status === "running"
      ? [
          {
            tick: "pause",
            label: head.paused ? "Resume" : "Pause",
            icon: head.paused ? PlayIcon : PauseIcon,
            primary: true,
            busy,
            act: pause,
          } satisfies RecordAction,
          {
            tick: "stop",
            label: "Stop",
            icon: SquareIcon,
            busy,
            view: (dropdown) => (
              <AskView
                dropdown={dropdown}
                title={`Stop ${head.automationName}?`}
                description="The bot stops looking for coins and calls off the orders that have not bought anything. Coins already held keep their stops and targets. Use Pause to leave every order where it is."
                confirmLabel="Stop bot"
                destructive={false}
                onConfirm={() =>
                  act(async () => {
                    await stopFlow(head.automationId)
                    await onRefresh()
                  })
                }
              />
            ),
          } satisfies RecordAction,
        ]
      : []),
    ...(head.status === "stopped"
      ? [
          {
            tick: "again",
            label: "Run again",
            icon: PlayIcon,
            primary: true,
            busy,
            view: (dropdown) => <RunAgainView dropdown={dropdown} head={head} act={act} onRunAgain={onRunAgain} />,
          } satisfies RecordAction,
        ]
      : []),
    { tick: "canvas", label: "Open canvas", short: "Canvas", icon: WorkflowIcon, act: onOpenCanvas },
    deleteAction({
      title: `Delete ${head.automationName}?`,
      description: BOT_GOES,
      refusal: head.status === "stopped" ? undefined : BOT_STILL_ON,
      onDelete,
    }),
  ]
}

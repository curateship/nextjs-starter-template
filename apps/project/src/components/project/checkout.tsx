import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { StatusBadge } from "@/components/project/task-bits"
import { FormButtons, FormSection } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { checkOutForTheDay, type CheckinPage } from "@/lib/api/project/checkins"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { clockIn, longDayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS, isOpenStatus } from "@/lib/project/rules"
import { todaysPicks } from "@/lib/project/todays-picks"

/**
 * The optional evening check-out, a dropdown under the Check out button on My
 * dashboard. Today's picks are listed with their status, and ticking one marks
 * it Done on Check out. "Plan your next check-in" ticks open tasks that the
 * next check-in starts with already picked, and "What's left" starts
 * tomorrow's Yesterday box for me to change. Tyler's rule: it is optional.
 * Nothing reminds anyone, and nobody but the site admin sees it.
 */
export function CheckoutView({ page, back, onLeave, onClose }: ActionView & { page: CheckinPage }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const picks = todaysPicks(page)
  const savedNote = page.checkout?.noteLeft ?? ""
  const savedPlan = page.checkout?.tomorrowTaskIds ?? []
  const [done, setDone] = React.useState<Set<string>>(() => new Set())
  const [note, setNote] = React.useState(savedNote)
  const [plan, setPlan] = React.useState<Set<string>>(() => new Set(savedPlan))
  // Everything still open and mine, the same list the check-in offers.
  const openTasks = page.groups.flatMap((group) => group.tasks).filter((task) => isOpenStatus(task.status))
  const planChanged = plan.size !== savedPlan.length || savedPlan.some((id) => !plan.has(id))

  async function save() {
    const tomorrowTaskIds = [...plan].filter((id) => !done.has(id))
    if (!(await run(() => checkOutForTheDay({ doneTaskIds: [...done], noteLeft: note, tomorrowTaskIds })))) return
    await router.invalidate()
    onClose()
  }

  return (
    <DropdownView
      back={back}
      title={`Check out · ${longDayLabel(page.today.day)}`}
      tip="Optional. Only you and the site admin see this, and nothing reminds you to do it."
      dirty={done.size > 0 || note !== savedNote || planChanged}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void save()}
      footer={<FormButtons submitLabel="Check out" busy={busy} onCancel={onLeave} />}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {page.checkout?.at ? (
          <p className="text-sm text-muted-foreground">
            You checked out at {clockIn(page.checkout.at, page.clock.zone)}. You can change it until the day ends.
          </p>
        ) : null}
        <FormSection title="Today's picks" tip="Tick what you finished. It's marked Done when you check out.">
          {picks.length === 0 ? (
            <p className="text-sm text-muted-foreground">You picked nothing today.</p>
          ) : (
            <ul className="grid gap-2">
              {picks.map((task) => (
                <TickRow
                  key={task.id}
                  id={`checkout-${task.id}`}
                  title={task.title}
                  checked={task.status === "done" || done.has(task.id)}
                  disabled={task.status === "done" || busy}
                  onTick={(on) => setDone((current) => withTick(current, task.id, on))}
                >
                  {task.projectName}
                  <StatusBadge status={task.status} />
                </TickRow>
              ))}
            </ul>
          )}
        </FormSection>
        <FormSection
          title="Plan your next check-in"
          tip="Tick what you'll work on next. Your next check-in opens with them already picked, and you can still change them then."
        >
          {openTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing else is open for you.</p>
          ) : (
            <ul className="grid gap-2">
              {openTasks.map((task) => {
                const finishing = done.has(task.id)
                return (
                  <TickRow
                    key={task.id}
                    id={`checkout-plan-${task.id}`}
                    title={task.title}
                    checked={!finishing && plan.has(task.id)}
                    disabled={finishing || busy}
                    onTick={(on) => setPlan((current) => withTick(current, task.id, on))}
                  >
                    {finishing ? "Being marked Done today" : task.projectName}
                  </TickRow>
                )
              })}
            </ul>
          )}
        </FormSection>
        <FormSection title="What's left" tip={`It starts tomorrow's ${page.questions.yesterday} box, for you to change.`}>
          <div className="grid gap-2">
            <Label htmlFor="checkout-note-left">Note for tomorrow</Label>
            <Textarea
              id="checkout-note-left"
              rows={1}
              value={note}
              maxLength={LIMITS.checkinNote}
              placeholder="Contact form half done"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </FormSection>
      </div>
    </DropdownView>
  )
}

function withTick(current: Set<string>, id: string, on: boolean) {
  const next = new Set(current)
  if (on) next.add(id)
  else next.delete(id)
  return next
}

/** One task to tick, with a muted line under its title. */
function TickRow({
  id,
  title,
  checked,
  disabled,
  onTick,
  children,
}: {
  id: string
  title: string
  checked: boolean
  disabled: boolean
  onTick: (on: boolean) => void
  children: React.ReactNode
}) {
  return (
    <li className="flex items-start gap-3 rounded-lg border p-3">
      <Checkbox
        id={id}
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onTick(value === true)}
      />
      <div className="grid min-w-0 flex-1 gap-1">
        <Label htmlFor={id} className="font-medium break-words">
          {title}
        </Label>
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{children}</span>
      </div>
    </li>
  )
}

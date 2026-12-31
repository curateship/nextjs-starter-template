import * as React from "react"
import { PlusIcon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { DropdownView } from "@/components/shared/dropdown-view"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { writeNewsletterDraft, type NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { loadNewsletterTemplates, type NewsletterTemplateRow } from "@/lib/api/newsletters/templates"
import { dayFromPicker, dayForPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

const TIP = "It is a draft, and nothing is sent. A draft you haven't sent moves to Skipped."

/** Write a draft (task newsletters/01, Part 28): the template, and the days to cover. */
function useWriteDraft(templateId: string | null, onStarted: (job: NewsletterJobRow) => void) {
  const [picked, setPicked] = React.useState<string | null>(templateId)
  const [days, setDays] = React.useState<{ from: string; to: string } | null>(null)
  const [run, busy] = useAsyncAction(getNewsletterErrorMessage)
  const submit = () =>
    void run(async () => {
      const job = await writeNewsletterDraft({ templateId: picked, chosen: days })
      setDays(null)
      setPicked(templateId)
      onStarted(job)
    })
  return { picked, setPicked, days, setDays, busy, submit }
}

const SINCE = "since"
const CHOSEN = "chosen"

function WriteDraftFields({ picked, setPicked, days, setDays, busy }: ReturnType<typeof useWriteDraft>) {
  const templates = useLoad(loadNewsletterTemplates, getNewsletterErrorMessage, { remember: "newsletter-templates" })
  const list: NewsletterTemplateRow[] = templates.data ?? []
  const main = list.find((template) => template.isMain)
  const id = React.useId()
  const [{ today, inAWeek }] = React.useState(() => ({ today: dayFromPicker(new Date()), inAWeek: dayFromPicker(new Date(Date.now() + 6 * 86_400_000)) }))
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-template`} hint={TIP}>
          Template
        </FieldLabel>
        {/* The select answers "" by itself when its first templates arrive while it is open. Nobody picked that. */}
        <Select value={picked ?? main?.id ?? ""} disabled={busy} onValueChange={(id) => id && setPicked(id)}>
          <SelectTrigger id={`${id}-template`} className="w-full">
            <SelectValue placeholder={templates.error ?? "Reading the templates"} />
          </SelectTrigger>
          <SelectContent>
            {list.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name}
                {template.isMain ? ", the main one" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-days`} hint="Days you choose replace what Events and Festivals show. Once the first of them has started, everything else is counted from it too.">
          What it covers
        </FieldLabel>
        <Select value={days ? CHOSEN : SINCE} disabled={busy} onValueChange={(next) => setDays(next === CHOSEN ? { from: today, to: inAWeek } : null)}>
          <SelectTrigger id={`${id}-days`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SINCE}>Since the last sent newsletter</SelectItem>
            <SelectItem value={CHOSEN}>Days I choose</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {days ? (
        <div className="grid grid-cols-2 gap-2">
          {(["from", "to"] as const).map((end) => (
            <div key={end} className="grid gap-2">
              <FieldLabel htmlFor={`${id}-${end}`}>{end === "from" ? "From" : "To"}</FieldLabel>
              <DatePicker
                id={`${id}-${end}`}
                short
                disabled={busy}
                value={dayForPicker(days[end])}
                onChange={(day) => {
                  if (!day) return
                  const next = { ...days, [end]: dayFromPicker(day) }
                  // The other end moves along rather than being refused.
                  setDays(next.to < next.from ? { from: next[end], to: next[end] } : next)
                }}
              />
            </div>
          ))}
        </div>
      ) : null}
    </>
  )
}

/** The header's + and the one in the left page's header. */
export function WriteDraftDropdown({ left = false, onStarted }: { left?: boolean; onStarted: (job: NewsletterJobRow) => void }) {
  const [open, setOpen] = React.useState(false)
  const form = useWriteDraft(null, (job) => {
    setOpen(false)
    onStarted(job)
  })
  return (
    <NewRecordDropdown
      label="Write a draft"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Write the draft"
      busy={form.busy}
      onSubmit={form.submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="Write a draft" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="Write a draft">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">Write a draft</span>
          </DashboardToolbarButton>
        )
      }
    >
      <WriteDraftFields {...form} />
    </NewRecordDropdown>
  )
}

/** "Write a draft from it", in a template's footer. */
export function WriteDraftView({ templateId, onStarted, back, onLeave, onClose }: ActionView & { templateId: string; onStarted: (job: NewsletterJobRow) => void }) {
  const form = useWriteDraft(templateId, (job) => {
    onClose()
    onStarted(job)
  })
  return (
    <DropdownView
      title="Write a draft"
      back={back}
      busy={form.busy}
      onLeave={onLeave}
      onSubmit={form.submit}
      footer={<FormButtons submitLabel="Write the draft" busy={form.busy} onCancel={onLeave} />}
    >
      <WriteDraftFields {...form} />
    </DropdownView>
  )
}

import * as React from "react"
import { EyeIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Cents as dollars: 420 is $4.20. */
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`
const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" })

function MoneyLines({ rows }: { rows: { label: string; cents: number }[] }) {
  return (
    <dl className="grid gap-1.5 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="tabular-nums">{dollars(row.cents)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What the AI cost on one network this month, over the projects whose posts show. */
export function SpendDropdown({
  name,
  parts,
  total,
  days,
  onClose,
}: {
  name: string
  parts: { label: string; cents: number }[]
  total: number
  /** The last two weeks, day by day, where the network keeps them. */
  days: { day: string; cents: number }[]
  onClose: () => void
}) {
  return (
    <FormDropdown open title="AI spend" onClose={onClose}>
      <MoneyLines rows={[{ label: `${name}'s AI this month`, cents: total }, ...parts]} />
      {days.length ? (
        <div className="grid gap-2 border-t pt-4">
          <p className="text-xs font-medium text-muted-foreground">The last two weeks</p>
          <MoneyLines rows={days.map((day) => ({ label: dayFormat.format(new Date(`${day.day}T12:00:00Z`)), cents: day.cents }))} />
        </div>
      ) : null}
    </FormDropdown>
  )
}

/** Who was hidden, each with a button that shows their posts again. */
export function HiddenDropdown({
  title,
  none,
  rows,
  onShow,
  describeError,
  onClose,
}: {
  title: string
  none: string
  rows: { id: string; name: string }[]
  onShow: (id: string) => Promise<unknown>
  describeError: (error: unknown) => string
  onClose: () => void
}) {
  const [busy, setBusy] = React.useState<string | null>(null)
  return (
    <FormDropdown open title={title} onClose={onClose}>
      {rows.length ? (
        <ul className="grid gap-2">
          {rows.map((row) => (
            <li key={row.id} className="flex min-w-0 items-center justify-between gap-2">
              <span className="truncate text-sm">{row.name}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Show ${row.name} again`}
                disabled={busy === row.id}
                onClick={async () => {
                  setBusy(row.id)
                  try {
                    await onShow(row.id)
                  } catch (error) {
                    showErrorToast(describeError(error))
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                {busy === row.id ? <Loader2Icon className="animate-spin" /> : <EyeIcon />}
                Show again
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{none}</p>
      )}
    </FormDropdown>
  )
}

/** One idea, with the button that adds it. */
export function IdeaRow({ label, detail, busy, onAdd }: { label: string; detail: React.ReactNode; busy: boolean; onAdd: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-sm">{label}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <Button type="button" variant="outline" size="sm" aria-label={`Add ${label}`} disabled={busy} onClick={onAdd}>
        {busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
        Add
      </Button>
    </div>
  )
}

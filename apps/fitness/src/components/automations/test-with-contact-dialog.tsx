import * as React from "react"
import { CheckIcon, Loader2Icon } from "lucide-react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarSearch } from "@/components/shared/dashboard-toolbar"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getAutomationRunErrorMessage,
  listAutomationTestContacts,
  testAutomationWithContact,
  type AutomationTestContact,
} from "@/lib/api/automations/automation-runs"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

export function TestWithContactDialog({
  open,
  automationId,
  onOpenChange,
  onStarted,
}: {
  open: boolean
  automationId: string
  onOpenChange: (open: boolean) => void
  onStarted: (runId: string) => void | Promise<void>
}) {
  const searchId = React.useId()
  const [search, setSearch] = React.useState("")
  const [contacts, setContacts] = React.useState<AutomationTestContact[]>([])
  const [selected, setSelected] = React.useState<AutomationTestContact | null>(
    null
  )
  const [loading, setLoading] = React.useState(false)
  const [starting, setStarting] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    let current = true
    const timer = window.setTimeout(
      async () => {
        setLoading(true)
        try {
          const result = await listAutomationTestContacts(search)
          if (current) setContacts(result)
        } catch (error) {
          if (current) showErrorToast(getAutomationRunErrorMessage(error))
        } finally {
          if (current) setLoading(false)
        }
      },
      search ? 250 : 0
    )
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [open, search])

  function close() {
    if (starting) return
    setSearch("")
    setSelected(null)
    setContacts([])
    onOpenChange(false)
  }

  async function start() {
    if (starting) return
    if (!selected) {
      showErrorToast("Pick somebody to test with first.")
      return
    }
    setStarting(true)
    try {
      const { runId } = await testAutomationWithContact(
        automationId,
        selected.id
      )
      onOpenChange(false)
      setSearch("")
      setSelected(null)
      setContacts([])
      await onStarted(runId)
    } catch (error) {
      showErrorToast(getAutomationRunErrorMessage(error))
    } finally {
      setStarting(false)
    }
  }

  return (
    <FormDropdown
      open={open}
      title="Test with one person"
      tip="Walks this flow using one contact's real details. Emails go to you with a TEST subject, and outside changes are skipped. The contact never receives an email and nothing about them is changed."
      busy={starting}
      onClose={close}
      footer={<>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={starting}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={starting}
            onClick={() => void start()}
          >
            {starting ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Start test
          </Button>
        </>}
    >
          <div className="grid min-w-0 flex-1 gap-2">
            <Label htmlFor={searchId}>Search contacts</Label>
            <DashboardToolbarSearch
              id={searchId}
              className="min-w-0 flex-1 sm:flex-1"
              inputClassName="sm:w-full lg:w-full"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setSelected(null)
              }}
              placeholder="Name or email…"
            />
          </div>

              {loading ? (
                <LoadingRow label="Finding contacts…" />
              ) : contacts.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {search.trim()
                    ? "No contacts you could email match that search."
                    : "There are no contacts you could email to test with."}
                </p>
              ) : (
                <div className="grid gap-1" role="group" aria-label="People to test with">
                  {contacts.map((contact) => {
                    const chosen = selected?.id === contact.id
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => setSelected(contact)}
                        className={cn(
                          "grid min-w-0 grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-lg border px-3 py-2 text-left hover:bg-muted/50",
                          focusRing,
                          chosen
                            ? "border-primary bg-muted/50"
                            : "border-transparent"
                        )}
                      >
                        <span className="truncate text-sm font-medium">
                          {contact.name || contact.email}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {/* Which list they are on: a subscriber flow is
                              tested on a subscriber, an account flow on an
                              account (9 Nov 2026). */}
                          {contact.kind === "account" ? "Account" : "Subscriber"} · {contact.email}
                        </span>
                        {chosen ? (
                          <CheckIcon className="col-start-2 row-span-2 row-start-1 size-4 self-center" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )}
                </FormDropdown>
  )
}

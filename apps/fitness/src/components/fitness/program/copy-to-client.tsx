import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { copyToClient, loadLinkedClients } from "@/lib/api/fitness/coaching"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Copy to clients, in the ⋮ of a coach's own program. The coach ticks any of
 * the clients who said yes (Tyler, 1 Jan 2027, pick 92); the week, its rules
 * and its length are copied into each one's account, with each heavy lift
 * starting at 75 out of 100 of that client's best. An exercise the coach made
 * themselves is left out.
 *
 * They are copied one at a time. A client who got theirs loses the tick and
 * can't be ticked again in here, so a second try never gives anybody two.
 */
export function CopyToClientView({ programId, programName, back, onLeave, onClose }: ActionView & { programId: string; programName: string }) {
  // Read each time this opens, so a client who said yes a minute ago is offered.
  const read = useLoad(loadLinkedClients, getFitnessErrorMessage)
  const clients = read.data
  const [ticked, setTicked] = React.useState<readonly string[]>([])
  const [done, setDone] = React.useState<readonly string[]>([])
  const [busy, setBusy] = React.useState(false)

  async function copy() {
    if (!ticked.length) return showErrorToast("Tick the clients to copy it to.")
    setBusy(true)
    const failed: { id: string; why: string }[] = []
    for (const id of ticked) {
      try {
        await copyToClient(programId, id)
        setDone((was) => [...was, id])
      } catch (error) {
        failed.push({ id, why: getFitnessErrorMessage(error) })
      }
    }
    setBusy(false)
    if (!failed.length) return onClose()
    setTicked(failed.map(({ id }) => id))
    const nameOf = (id: string) => clients?.find((client) => client.userId === id)?.name ?? "A client"
    showErrorToast(`Not copied to ${failed.map(({ id }) => nameOf(id)).join(", ")}. ${failed[0].why}`)
  }

  const some = Boolean(clients?.length)
  return (
    <DropdownView
      title="Copy to clients"
      tip={`${programName}'s week, rules and length go into their accounts. Heavy lifts start at 75 out of 100 of their own best, or empty where they gave none. Pictures and starting data stay here.`}
      back={back}
      dirty={ticked.length > 0}
      busy={busy}
      onLeave={onLeave}
      onSubmit={some ? () => void copy() : undefined}
      footer={
        some ? (
          <FormButtons
            submitLabel={ticked.length > 1 ? `Copy to ${ticked.length} clients` : ticked.length ? "Copy to 1 client" : "Copy"}
            busy={busy}
            onCancel={onClose}
          />
        ) : undefined
      }
    >
      {read.error && !clients ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !clients ? (
        <LoadingRow label="Loading your clients" />
      ) : clients.length === 0 ? (
        <p className="text-sm text-muted-foreground">No client has said yes yet. Invite one from Clients on Programs.</p>
      ) : (
        <ScrollArea className="-mx-1.5" viewportClassName="max-h-64">
          <ul className="grid grid-cols-[minmax(0,1fr)]" aria-label="Clients">
            {clients.map((client) => {
              const copied = done.includes(client.userId)
              return (
                <li key={client.userId}>
                  <label className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-muted has-disabled:cursor-default">
                    <Checkbox
                      checked={copied || ticked.includes(client.userId)}
                      disabled={copied || busy}
                      onCheckedChange={(on) =>
                        setTicked((was) => (on === true ? [...was, client.userId] : was.filter((id) => id !== client.userId)))
                      }
                    />
                    <span className="min-w-0 flex-1 truncate">{client.name}</span>
                    {copied ? <span className="shrink-0 text-xs text-muted-foreground">Copied</span> : null}
                  </label>
                </li>
              )
            })}
          </ul>
        </ScrollArea>
      )}
    </DropdownView>
  )
}

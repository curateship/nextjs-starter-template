import * as React from "react"
import { PlusIcon } from "lucide-react"

import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { IconButton } from "@/components/fitness/icon-button"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { changeClients } from "@/lib/api/fitness/coaching"
import { showErrorToast } from "@/lib/toast/error-toast"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Asks someone to be coached, by the email on their account. They answer on
 * their own Programs dashboard; until then the coach sees nothing of theirs.
 */
export function InviteClient({ left = false }: { left?: boolean }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [email, setEmail] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [act, busy] = useProgramAction()

  async function invite() {
    const typed = email.trim()
    if (!EMAIL.test(typed)) {
      setInvalid(true)
      return showErrorToast("Type the email address on their account.")
    }
    if (!(await act(() => changeClients({ action: "invite", email: typed })))) return
    setOpen(false)
    setEmail("")
  }

  return (
    <NewRecordDropdown
      label="Invite a client"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Send request"
      busy={busy}
      align={left ? "start" : "end"}
      onSubmit={() => void invite()}
      trigger={
        left ? (
          <IconButton label="Invite a client">
            <PlusIcon />
          </IconButton>
        ) : (
          <DashboardToolbarButton type="button">
            <PlusIcon className="size-4" />
            Invite client
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={id} hint="They need an account already. Nothing of theirs is shared with you until they say yes.">
          Their email
        </FieldLabel>
        <Input
          id={id}
          type="email"
          autoComplete="off"
          value={email}
          autoFocus
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setEmail(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
    </NewRecordDropdown>
  )
}

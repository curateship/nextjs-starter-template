import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getBroadcastErrorMessage } from "@/lib/api/email/broadcasts"
import { testAddressProblem } from "@/lib/broadcasts/test-address"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * "Send a test", from a broadcast's or a template's footer: one address and
 * Send (Tyler, 4 Dec 2026: "The send myself a test should open a popover that
 * i can put any email to test, not just whats in the setting"). The box starts
 * on the signed-in address, so sending to yourself is one click.
 *
 * `send` sends one copy of this broadcast or template to the address.
 * `beforeSend` saves what is typed first, so the test is what is on screen.
 * A good send closes it and says nothing more, as every test send in the CRM
 * does; a failure says why, and the address stays as typed.
 */
export function SendTestView({
  send: sendCopy,
  defaultAddress,
  beforeSend,
  back,
  onLeave,
  onClose,
}: ActionView & {
  send: (toEmail: string) => Promise<{ ok: boolean; error?: string }>
  defaultAddress: string
  beforeSend: () => Promise<boolean>
}) {
  const [address, setAddress] = React.useState(defaultAddress)
  const [invalid, setInvalid] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const id = React.useId()

  const send = async () => {
    if (sending) return
    const problem = testAddressProblem(address)
    setInvalid(problem !== null)
    if (problem) {
      showErrorToast(problem)
      return
    }
    setSending(true)
    try {
      if (!(await beforeSend())) return
      const result = await sendCopy(address.trim())
      if (result.ok) onClose()
      else showErrorToast(result.error ?? "The test send did not go through.")
    } catch (error) {
      showErrorToast(getBroadcastErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <DropdownView
      title="Send a test"
      back={back}
      busy={sending}
      onLeave={onLeave}
      onSubmit={() => void send()}
      footer={<FormButtons submitLabel="Send" busy={sending} onCancel={onLeave} />}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Send to</Label>
        <Input
          id={id}
          type="email"
          autoFocus
          value={address}
          aria-invalid={invalid || undefined}
          placeholder="you@example.com"
          onChange={(event) => {
            setAddress(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
    </DropdownView>
  )
}

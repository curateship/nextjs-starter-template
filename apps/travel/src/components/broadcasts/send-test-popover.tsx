import * as React from "react"
import { Loader2Icon, SendIcon } from "lucide-react"

import { ActionRow } from "@/components/crm/crm-record-menu"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { getBroadcastErrorMessage } from "@/lib/api/email/broadcasts"
import { testAddressProblem } from "@/lib/broadcasts/test-address"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A broadcast's or a template's ⋮ "Send a test": a small box beside the row with one
 * address and Send (Tyler, 4 Dec 2026: "The send myself a test should open a
 * popover that i can put any email to test, not just whats in the setting").
 * The box starts on the signed-in address, so sending to yourself is one press.
 *
 * `send` sends one copy of this broadcast or template to the address.
 * `beforeSend` saves what is typed first, so the test is what is on screen.
 * A good send says nothing more, as every test send in the CRM does; a failure
 * says why, and the box stays open with the address as typed.
 */
export function SendTestPopover({
  send: sendCopy,
  defaultAddress,
  beforeSend,
}: {
  send: (toEmail: string) => Promise<{ ok: boolean; error?: string }>
  defaultAddress: string
  beforeSend: () => Promise<boolean>
}) {
  const [open, setOpen] = React.useState(false)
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
      if (!result.ok) showErrorToast(result.error ?? "The test send did not go through.")
    } catch (error) {
      showErrorToast(getBroadcastErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ActionRow icon={sending ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}>
          {sending ? "Sending…" : "Send a test"}
        </ActionRow>
      </PopoverTrigger>
      <PopoverContent align="end" side="bottom" collisionPadding={16} className="w-[min(20rem,calc(100vw-2rem))] p-3">
        <form
          // The address is checked here, in plain words, not by the browser.
          noValidate
          className="grid gap-2"
          onSubmit={(event) => {
            // Enter in the box sends, the same as the button.
            event.preventDefault()
            void send()
          }}
        >
          <Label htmlFor={id}>Send to</Label>
          <div className="flex items-center gap-2">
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
            <Button type="submit" variant="outline" className="shrink-0">
              {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Send
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}

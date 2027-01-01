import * as React from "react"
import { PlusIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { addTrader, getCopyTradeErrorMessage } from "@/lib/api/trade/copy-trade"
import { readWalletAddress, walletAddressProblem } from "@/lib/free-tools/wallet-checker"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Add wallet: one address, read at once and opened. It joins the nightly read from then on. */
export function AddWalletDropdown({ onAdded }: { onAdded: (address: string) => void }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [typed, setTyped] = React.useState("")
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)

  const add = () => {
    const address = readWalletAddress(typed)
    if (!address) return showErrorToast(walletAddressProblem(typed) ?? "Paste a Hyperliquid wallet address.")
    void run(async () => {
      await addTrader(address)
      setOpen(false)
      setTyped("")
      onAdded(address)
    })
  }

  return (
    <NewRecordDropdown
      label="Add wallet"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Add wallet"
      busy={busy}
      onSubmit={add}
      trigger={
        <DashboardToolbarButton type="button" aria-label="Add wallet">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Add wallet</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={id}
          hint="Trade reads the wallet now, and again every night. It shows under Filter, Added by you, whether or not it can be ranked."
        >
          Hyperliquid address
        </FieldLabel>
        <Input
          id={id}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="0x…"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
    </NewRecordDropdown>
  )
}

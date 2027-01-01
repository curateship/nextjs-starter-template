import * as React from "react"
import { PlusIcon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { addTrader, getCopyTradeErrorMessage } from "@/lib/api/trade/copy-trade"
import { readWalletAddress, walletAddressProblem } from "@/lib/free-tools/wallet-checker"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/**
 * Add wallet: one address, read at once and opened. It joins the nightly read
 * from then on. In the Traders header, and as the left header's + (`left`).
 */
export function AddWalletDropdown({ left = false, onAdded }: { left?: boolean; onAdded: (address: string) => void }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [typed, setTyped] = React.useState("")
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const address = readWalletAddress(typed)
  const needed = useNeededBoxes({
    [id]: address ? undefined : (walletAddressProblem(typed) ?? "Paste a Hyperliquid wallet address."),
  })

  const add = () => {
    if (needed.refused() || !address) return
    void run(async () => {
      await addTrader(address)
      setOpen(false)
      setTyped("")
      needed.startAgain()
      onAdded(address)
    })
  }

  return (
    <NewRecordDropdown
      label="Add wallet"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Add wallet"
      busy={busy}
      onSubmit={add}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="Add wallet" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="Add wallet">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">Add wallet</span>
          </DashboardToolbarButton>
        )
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
          {...needed.mark(id)}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="0x…"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <BoxProblem id={id} words={needed.words(id)} />
      </div>
    </NewRecordDropdown>
  )
}

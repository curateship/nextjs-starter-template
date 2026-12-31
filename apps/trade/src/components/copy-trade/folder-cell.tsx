import * as React from "react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getCopyTradeErrorMessage, makeTraderFolder, setTraderFolder } from "@/lib/api/trade/copy-trade"
import type { TraderFolder } from "@/lib/copy-trade/trader"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** What a folder menu holds beside the folders themselves. */
const NONE = "none"
const NEW = "new"

/**
 * Filing traders in a folder: the table's Folder cell, the Folder line in
 * Details and the menu over ticked rows all offer these choices. New folder
 * asks for a name and puts the same traders in it.
 */
export function useTraderFiling(folders: readonly TraderFolder[], onFiled: () => Promise<unknown> | void) {
  const [naming, setNaming] = React.useState<string[] | null>(null)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  return {
    options: [
      { value: NONE, label: "No folder" },
      ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
      { value: NEW, label: "New folder…" },
    ],
    selected: (folderId: string | null) => folderId ?? NONE,
    nameOf: (picked: string) => folders.find((folder) => folder.id === picked)?.name ?? null,
    busy,
    pick: async (picked: string, addresses: string[]) => {
      if (picked === NEW) return setNaming(addresses)
      await run(async () => {
        await setTraderFolder(addresses, picked === NONE ? null : picked)
        await onFiled()
      })
    },
    /** Drawn beside whatever offers the choices. */
    window: naming ? (
      <NewFolderDropdown
        traders={naming}
        onClose={() => setNaming(null)}
        onMade={async () => {
          setNaming(null)
          await onFiled()
        }}
      />
    ) : null,
  }
}

function NewFolderDropdown({
  traders,
  onMade,
  onClose,
}: {
  traders: string[]
  onMade: () => Promise<void>
  onClose: () => void
}) {
  const id = React.useId()
  const [name, setName] = React.useState("")
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  return (
    <FormDropdown
      open
      title="New folder"
      dirty={name.trim() !== ""}
      busy={busy}
      submitLabel="Make folder"
      onSubmit={() =>
        void run(async () => {
          await makeTraderFolder(name, traders)
          await onMade()
        })
      }
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>Name</Label>
        <Input id={id} autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </div>
    </FormDropdown>
  )
}

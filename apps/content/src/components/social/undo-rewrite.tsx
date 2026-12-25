import { Undo2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"

/** Puts back the words Write with AI wrote over. On a line of its own, so the buttons under it stay where they are. */
export function UndoRewrite({ disabled, onUndo }: { disabled: boolean; onUndo: () => void }) {
  return (
    <div className="flex">
      <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onUndo}>
        <Undo2Icon />
        Undo rewrite
      </Button>
    </div>
  )
}

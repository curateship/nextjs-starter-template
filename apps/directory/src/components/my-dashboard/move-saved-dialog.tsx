import * as React from "react"
import { FolderInputIcon, Loader2Icon } from "lucide-react"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { BoxProblem } from "@/components/shared/box-problem"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { getSaveErrorMessage, moveSaved, type SavedCollection, type SavedThing } from "@/lib/api/directory/saves"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/** One saved thing on its way to another list. */
export type MovingItem = { from: SavedCollection; name: string; subject: SavedThing }

export function MoveButton({ name, listName, busy, onClick }: { name: string; listName: string; busy: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={busy}
          aria-label={`Move ${name} from ${listName} to another list`}
          onClick={onClick}
        >
          <FolderInputIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Move or add to another list</TooltipContent>
    </Tooltip>
  )
}

const NEW_LIST = "new"

/** Moves a saved thing to another of the member's lists, or keeps it in both (task directory/52, Part 26). */
export function MoveSavedDialog({
  item,
  lists,
  onClose,
  onMoved,
}: {
  item: MovingItem | null
  lists: SavedCollection[]
  onClose: () => void
  /** Every list as it is now. */
  onMoved: (lists: SavedCollection[]) => void
}) {
  const shown = useLastValue(item)
  const others = lists.filter((list) => list.siteId === item?.from.siteId && list.id !== item.from.id)
  const first = others[0]?.id ?? NEW_LIST
  const [to, setTo] = React.useState(first)
  const [newName, setNewName] = React.useState("")
  const [run, busy] = useAsyncAction(getSaveErrorMessage)
  const needed = useNeededBoxes({
    "move-saved-name": to === NEW_LIST && !newName.trim() ? "Give the new list a name." : undefined,
  })

  async function save(keep: boolean) {
    if (!item || needed.refused()) return
    const done = await run(async () =>
      onMoved(
        await moveSaved({
          workspaceId: item.from.siteId,
          fromId: item.from.id,
          to: to === NEW_LIST ? { newName: newName.trim() } : { listId: to },
          keep,
          subject: item.subject,
        })
      )
    )
    if (done) onClose()
  }

  return (
    <FormDialog open={Boolean(item)} dirty={to !== first || newName !== ""} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              <WrappedTitle>Move {shown ? quoteOneLine(shown.name) : "this"}</WrappedTitle>
            </DialogTitle>
            <DialogDescription>It is in {shown ? quoteOneLine(shown.from.name) : "a list"} now.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>The other list</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <FieldLabel htmlFor="move-saved-to">List</FieldLabel>
                  <Select value={to} onValueChange={setTo} disabled={busy}>
                    <SelectTrigger id="move-saved-to" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {others.map((list) => (
                        <SelectItem key={list.id} value={list.id}>
                          {list.name}
                        </SelectItem>
                      ))}
                      <SelectItem value={NEW_LIST}>A new list</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {to === NEW_LIST ? (
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="move-saved-name">Name</FieldLabel>
                    <Input
                      id="move-saved-name"
                      value={newName}
                      maxLength={80}
                      disabled={busy}
                      {...needed.mark("move-saved-name")}
                      onChange={(event) => setNewName(event.target.value)}
                    />
                    <BoxProblem id="move-saved-name" words={needed.words("move-saved-name")} />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
              Cancel
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void save(true)}>
              Keep in both
            </Button>
            <Button type="button" disabled={busy} onClick={() => void save(false)}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

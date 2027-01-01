import * as React from "react"
import { FolderIcon, TagIcon, TagsIcon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { BulkPick } from "@/components/shared/three-panel/records-list"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Move to folder, Set label and Add tag for the ticked rows, for a list whose
 * records are sorted that way (Profiles and Emails).
 */
export function bulkSorting({
  folders,
  labels,
  onFolder,
  onLabel,
  onTag,
  these,
  tagTip,
  describeError,
}: {
  folders: readonly { id: string; name: string }[]
  /** `dot` is a label's own colour. */
  labels: readonly { id: string; name: string; dot?: string }[]
  onFolder: (folderId: string | null) => void
  onLabel: (labelId: string | null) => void
  onTag: (tag: string) => Promise<unknown>
  /** "3 profiles". */
  these: string
  tagTip: string
  describeError: (error: unknown) => string
}): (BulkPick | RecordAction)[] {
  return [
    { key: "folder", label: "Move to folder", icon: FolderIcon, content: (menu) => <Choices list={folders} none="No folder" close={menu.close} onPick={onFolder} /> },
    { key: "label", label: "Set label", icon: TagIcon, content: (menu) => <Choices list={labels} none="No label" close={menu.close} onPick={onLabel} /> },
    {
      tick: "tag",
      label: "Add tag",
      icon: TagsIcon,
      view: (dropdown) => <TagForm {...dropdown} title={`Add a tag to ${these}`} tip={tagTip} describeError={describeError} work={onTag} />,
    },
  ]
}

function Choices({
  list,
  none,
  close,
  onPick,
}: {
  list: readonly { id: string; name: string; dot?: string }[]
  none: string
  close: () => void
  onPick: (id: string | null) => void
}) {
  const pick = (id: string | null) => () => {
    close()
    onPick(id)
  }
  return (
    <>
      {list.map((one) => (
        <SelectedMenuRow key={one.id} onClick={pick(one.id)}>
          {one.dot ? <span aria-hidden className={`size-2 rounded-full ${one.dot}`} /> : null}
          {one.name}
        </SelectedMenuRow>
      ))}
      {list.length ? <SelectedMenuSeparator /> : null}
      <SelectedMenuRow onClick={pick(null)}>{none}</SelectedMenuRow>
    </>
  )
}

function TagForm({
  back,
  onLeave,
  onClose,
  title,
  tip,
  describeError,
  work,
}: ActionView & { title: string; tip: string; describeError: (error: unknown) => string; work: (tag: string) => Promise<unknown> }) {
  const id = React.useId()
  const [tag, setTag] = React.useState("")
  const [run, busy] = useAsyncAction(describeError)
  return (
    <DropdownView
      back={back}
      title={title}
      tip={tip}
      dirty={Boolean(tag.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => {
        // Never greyed while the box is empty: a click says what is missing (Polish/14 Part 30).
        if (!tag.trim()) return showErrorToast("Type a tag first.")
        void run(async () => {
          await work(tag.trim())
          onClose()
        })
      }}
      footer={<FormButtons submitLabel="Add tag" busy={busy} onCancel={onClose} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>Tag</Label>
        <Input id={id} autoFocus value={tag} onChange={(event) => setTag(event.target.value)} />
      </div>
    </DropdownView>
  )
}

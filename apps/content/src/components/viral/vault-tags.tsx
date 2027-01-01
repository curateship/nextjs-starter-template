import * as React from "react"
import { PlusIcon, TagIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { SelectedMenuRow, type SelectedMenuControls } from "@/components/shared/mass-select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TagInput } from "@/components/video-assets/tag-input"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cleanTag, splitTags, VAULT_TAG_MAX, VAULT_TAGS_PER_ITEM_MAX } from "@/lib/viral/vault"

/** The tag box of an idea or a hook, offering every tag this person has used. Tags keep their capitals. */
export function IdeaTagInput(props: { id: string; value: string[]; known: string[]; onChange: (next: string[]) => void }) {
  return <TagInput {...props} split={splitTags} max={VAULT_TAGS_PER_ITEM_MAX} placeholder="hooks, Q1" />
}

/** The Tags card of an idea and a hook (Tyler, 4 Nov 2026: "Status and tags"). Each change saves at once. */
export function TagsCard({ id, storageId, value, known, onSave }: { id: string; storageId: string; value: string[]; known: string[]; onSave: (next: string[]) => Promise<unknown> }) {
  // Shown at once, and put back when the save is refused.
  const [shown, setShown] = React.useState<string[] | null>(null)
  return (
    <PanelCard icon={<TagIcon />} storageId={storageId} title="Tags">
      <Label htmlFor={id} className="sr-only">
        Tags
      </Label>
      <IdeaTagInput
        id={id}
        value={shown ?? value}
        known={known}
        onChange={(next) => {
          setShown(next)
          void onSave(next).finally(() => setShown(null))
        }}
      />
    </PanelCard>
  )
}

/** "Add a tag" for the ticked ideas: a new one, or one used before. */
export function AddTagPage({ menu, tags, onAdd }: { menu: SelectedMenuControls; tags: string[]; onAdd: (tag: string) => void }) {
  const [text, setText] = React.useState("")
  const add = (name: string) => {
    const tag = cleanTag(name)
    if (!tag) return showErrorToast("Type the tag's name first.")
    menu.close()
    onAdd(tag)
  }
  return (
    <>
      <form
        className="flex items-center gap-1 p-1"
        onSubmit={(event) => {
          event.preventDefault()
          add(text)
        }}
      >
        <Input aria-label="New tag" value={text} maxLength={VAULT_TAG_MAX} placeholder="New tag" onChange={(event) => setText(event.target.value)} />
        <button type="submit" aria-label="Add this tag" className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-accent focus-visible:bg-accent">
          <PlusIcon className="size-4" />
        </button>
      </form>
      {tags.map((tag) => (
        <SelectedMenuRow key={tag} onClick={() => add(tag)}>
          <TagIcon className="size-4 text-muted-foreground" />
          <span className="truncate">{tag}</span>
        </SelectedMenuRow>
      ))}
    </>
  )
}

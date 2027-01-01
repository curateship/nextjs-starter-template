import * as React from "react"
import { LinkIcon, PlusIcon, SearchIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { MenuAction } from "@/components/shared/folding-menu"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { isString, keptKey, useKept, useKeptOwner, useKeptPath } from "@/lib/content-app/kept-in-browser"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * "+ Add", an open research project's one primary button
 * (`workspace/docs/ig-research.md`). Add keywords takes several at once, one a
 * line or split by commas, each read straight away. Paste a link takes one
 * reel found somewhere else, saves it and has the AI watch it; its row says
 * how far that has got.
 */
export function AddToResearch({
  open,
  onOpenChange,
  busy,
  sample,
  onAddKeywords,
  onPaste,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  sample: boolean
  /** Both answer whether it worked, so what was typed stays when it didn't. */
  onAddKeywords: (typed: string) => Promise<boolean>
  onPaste: (url: string) => Promise<boolean>
}) {
  const [form, setForm] = React.useState<"keywords" | "link" | null>(null)
  // Half-typed keywords wait per project until they are added (coming-back.md).
  const [text, setText] = useKept(keptKey("ig-research-keywords", useKeptOwner(), useKeptPath()), "", isString)
  const [url, setUrl] = React.useState("")

  const change = (next: boolean) => {
    onOpenChange(next)
    if (next) setForm(null)
  }

  async function submit() {
    dismissErrorToast()
    if (sample) {
      showErrorToast("This is a sample, so nothing is added to it. Make your own project.")
      return
    }
    if (form === "keywords") {
      if (!(await onAddKeywords(text))) return
      setText("")
    } else {
      if (!url.trim()) {
        showErrorToast("Paste a link to an Instagram reel or post first.")
        return
      }
      if (!(await onPaste(url))) return
      setUrl("")
    }
    onOpenChange(false)
  }

  return (
    <NewRecordDropdown
      label={form === "link" ? "Paste a link" : form ? "Add keywords" : "Add"}
      open={open}
      onOpenChange={change}
      submitLabel={form === "link" ? "Add and analyse" : "Add keywords"}
      busy={busy}
      onSubmit={() => void submit()}
      choices={
        form ? undefined : (
          <div className="grid" role="group" aria-label="Add">
            <MenuAction icon={<SearchIcon className="size-4" />} onClick={() => setForm("keywords")}>
              Add keywords
            </MenuAction>
            <MenuAction icon={<LinkIcon className="size-4" />} onClick={() => setForm("link")}>
              Paste a link
            </MenuAction>
          </div>
        )
      }
      trigger={
        <DashboardToolbarButton type="button" aria-label="Add">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Add</span>
        </DashboardToolbarButton>
      }
    >
      {form === "link" ? (
        <div className="grid gap-2">
          <Label htmlFor="ig-add-link">Link</Label>
          <Input
            id="ig-add-link"
            autoFocus
            inputMode="url"
            autoComplete="off"
            value={url}
            maxLength={2048}
            placeholder="https://www.instagram.com/reel/…"
            onChange={(event) => setUrl(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">Saved here and watched by the AI, which spends from your monthly AI allowance.</p>
        </div>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="ig-add-keywords">Keywords</Label>
          <Textarea
            id="ig-add-keywords"
            autoFocus
            rows={2}
            value={text}
            maxLength={4_000}
            placeholder="desk stretches, #officeworkout, @deskfit.daily"
            onChange={(event) => setText(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">One a line or split by commas. Each is read straight away on a reading account.</p>
        </div>
      )}
    </NewRecordDropdown>
  )
}

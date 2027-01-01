import * as React from "react"
import { PlusIcon } from "lucide-react"

import { ProjectChoice } from "@/components/content-app/record-picture"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadViralProjects } from "@/lib/api/viral/viral-projects"
import { createOwnIdeaFn, type VaultItem } from "@/lib/api/viral/viral-vault"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { emptyWrittenPageBody, writtenPageBodyIsEmpty, type WrittenPageNode } from "@/lib/pages/written-page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { VAULT_TITLE_MAX } from "@/lib/viral/vault"

/**
 * "+ New idea", last in the Vault's header: the project, a title, and notes in
 * the shell's editor. The idea starts at Idea with no script; Write a script
 * on the idea writes one when clicked. The project list leaves out samples and
 * archived projects, which the server refuses too. What is typed stays when it
 * is clicked away, and clears once the idea is made.
 */
export function NewIdeaDropdown({
  open,
  onOpenChange,
  projectId,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The project it starts on: the one a saved view holds. */
  projectId?: string
  onCreated: (item: VaultItem) => void | Promise<void>
}) {
  const [picked, setPicked] = React.useState("")
  const [title, setTitle] = React.useState("")
  const [titleWrong, setTitleWrong] = React.useState(false)
  const [notes, setNotes] = React.useState<WrittenPageNode | null>(null)
  const [run, busy] = useAsyncAction(getViralErrorMessage)

  async function create(to: string) {
    if (!to) return showErrorToast("Make a project of your own first, then add ideas to it.")
    if (!title.trim()) {
      setTitleWrong(true)
      return showErrorToast("Give the idea a title first.")
    }
    await run(async () => {
      const item = await createOwnIdeaFn({ projectId: to, title, notes: notes && !writtenPageBodyIsEmpty(notes) ? JSON.stringify(notes) : "" })
      setTitle("")
      setNotes(null)
      onOpenChange(false)
      await onCreated(item)
    })
  }

  // Read when it opens, so a project made since is there.
  const read = useLoad(async () => (open ? (await loadViralProjects({ kind: "home" })).projects.filter((project) => !project.sample) : null), getViralErrorMessage, { keys: [open] })
  const projects = read.data ?? []
  const to = [picked, projectId].find((id) => projects.some((project) => project.id === id)) ?? projects[0]?.id ?? ""

  return (
    <NewRecordDropdown
      label="New idea"
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create idea"
      busy={busy}
      wide
      onSubmit={() => void create(to)}
      trigger={
        <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="New idea">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:hidden">New idea</span>
        </Button>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="viral-new-idea-title">Title</Label>
        <Input
          id="viral-new-idea-title"
          autoFocus
          value={title}
          maxLength={VAULT_TITLE_MAX}
          aria-invalid={titleWrong || undefined}
          placeholder="Three lunches you can make in ten minutes"
          onChange={(event) => {
            setTitle(event.target.value)
            if (event.target.value.trim()) setTitleWrong(false)
          }}
        />
      </div>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !read.data ? (
        <LoadingRow label="Finding your projects" />
      ) : projects.length ? (
        <div className="grid gap-2">
          <Label htmlFor="viral-new-idea-project">Project</Label>
          <Select value={to} onValueChange={setPicked}>
            <SelectTrigger id="viral-new-idea-project" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  <ProjectChoice projectId={project.id} name={project.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You have no project of your own yet. Make one first.</p>
      )}
      <div className="grid gap-2">
        <Label>Notes</Label>
        <IdeaNotes start={notes} onChange={setNotes} />
      </div>
    </NewRecordDropdown>
  )
}

/** The editor reads its starting words once, so it is handed the same ones for as long as it is open. */
function IdeaNotes({ start, onChange }: { start: WrittenPageNode | null; onChange: (notes: WrittenPageNode) => void }) {
  const [value] = React.useState(() => start ?? emptyWrittenPageBody())
  return <DocumentEditor value={value} placeholder="What it's about, how you'd film it" onChange={onChange} />
}

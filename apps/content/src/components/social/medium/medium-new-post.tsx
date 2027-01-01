import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { NewPostPopover } from "@/components/social/new-post-popover"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getMediumErrorMessage, loadRedditSources, type MediumModuleView } from "@/lib/api/social/medium"
import { showErrorToast } from "@/lib/toast/error-toast"

type Account = MediumModuleView["accounts"][number]

/**
 * New post as a dropdown, the way every dashboard's New button works
 * (Ui-standards). The form itself is `NewArticleForm`.
 */
export function MediumNewPost({
  open,
  onOpenChange,
  projectId,
  accounts,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  accounts: Account[]
  onCreate: (input: NewArticleInput) => Promise<void>
}) {
  // The form stays mounted while the popover is shut, so it starts afresh only once something is made.
  const [formKey, setFormKey] = React.useState(0)
  return (
    <NewPostPopover open={open} onOpenChange={onOpenChange}>
      <div className="p-3">
        <NewArticleForm
          key={formKey}
          projectId={projectId}
          accounts={accounts}
          onCreate={async (input) => {
            await onCreate(input)
            onOpenChange(false)
            setFormKey((count) => count + 1)
          }}
        />
      </div>
    </NewPostPopover>
  )
}

export type NewArticleInput = { about: string; accountId: string | null; redditCommentId?: string }

/**
 * What it is about first, then who publishes it, then whether it grows from a
 * Reddit comment that did well (part 30), and Create article at the bottom
 * right. The Reddit comments are read when the form first shows.
 */
function NewArticleForm({
  projectId,
  accounts,
  onCreate,
}: {
  projectId: string
  accounts: Account[]
  onCreate: (input: NewArticleInput) => Promise<void>
}) {
  const id = React.useId()
  const [about, setAbout] = React.useState("")
  const [accountId, setAccountId] = React.useState<string>("none")
  const [source, setSource] = React.useState<string>("none")
  const [sources, setSources] = React.useState<Array<{ id: string; text: string; upvotes: number | null; postTitle: string }> | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    loadRedditSources(projectId).then(
      (rows) => alive && setSources(rows),
      () => alive && setSources([])
    )
    return () => {
      alive = false
    }
  }, [projectId])

  async function create(event?: React.FormEvent) {
    event?.preventDefault()
    const picked = sources?.find((row) => row.id === source)
    if (!about.trim() && !picked) {
      showErrorToast("Say what the article is about, or pick a Reddit comment to grow it from.")
      return
    }
    setBusy(true)
    try {
      await onCreate({
        about: about.trim() || picked?.postTitle || "",
        accountId: accountId === "none" ? null : accountId,
        ...(picked ? { redditCommentId: picked.id } : {}),
      })
      setAbout("")
      setSource("none")
    } catch (failure) {
      showErrorToast(getMediumErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-4" onSubmit={create}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-about`}>What it is about</FieldLabel>
        <Input id={`${id}-about`} value={about} placeholder="How small teams pick a task tool" onChange={(event) => setAbout(event.target.value)} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-account`}>Post as</FieldLabel>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger id={`${id}-account`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Pick later</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {account.handle ? `@${account.handle}` : "Not signed in yet"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-source`} hint="A Reddit comment of yours that did well. The outline and the article grow from its words.">
          Grow it from
        </FieldLabel>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger id={`${id}-source`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Nothing, start from scratch</SelectItem>
            {(sources ?? []).map((row) => (
              <SelectItem key={row.id} value={row.id}>
                {row.upvotes !== null ? `${row.upvotes} upvotes: ` : ""}
                {row.postTitle.slice(0, 60)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          Create article
        </Button>
      </div>
    </form>
  )
}

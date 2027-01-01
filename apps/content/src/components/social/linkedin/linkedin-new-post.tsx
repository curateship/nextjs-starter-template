import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { NewPostPopover } from "@/components/social/new-post-popover"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getLinkedinErrorMessage, saveLinkedinPostDraft, writeLinkedinPostWords, type LinkedinModuleView, type LinkedinPostIdea, type LinkedinPostSource } from "@/lib/api/social/linkedin"
import { LINKEDIN_POST_KIND_WORDS, type LinkedinPostKind } from "@/lib/social/linkedin/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { linkedinAccountName } from "./linkedin-words"

type Account = LinkedinModuleView["accounts"][number]

/** The Select value for "nothing", since an item cannot be empty. */
const NONE = "none"

/** An empty draft of a kind, as `saveLinkedinPostDraft` takes it. */
function emptyDraft(projectId: string, kind: LinkedinPostKind, accountId: string | null, source: string) {
  return {
    projectId,
    postRowId: null,
    accountId,
    kind,
    text: "",
    title: "",
    pictureUrl: "",
    videoUrl: "",
    poll: null,
    tags: [],
    repostFindId: null,
    groupId: "",
    asPageId: "",
    source,
    scheduledFor: null,
  }
}

/** A draft that starts from a question people asked, written by the AI (part 35). Returns its id. */
export async function draftFromLinkedinIdea(projectId: string, idea: LinkedinPostIdea): Promise<string> {
  const draft = emptyDraft(projectId, "post", null, `question:${idea.findId}`)
  const { postRowId } = await saveLinkedinPostDraft(draft)
  try {
    const written = await writeLinkedinPostWords({ projectId, accountId: null, about: `${idea.question} ${idea.about}`, source: "", repostFindId: null, groupId: "", poll: false, asPage: "" })
    await saveLinkedinPostDraft({ ...draft, postRowId, text: written.text })
  } catch (failure) {
    showErrorToast(`The draft is made, but the AI did not write it. ${getLinkedinErrorMessage(failure)}`)
  }
  return postRowId
}

/**
 * New post as a dropdown, the way every dashboard's New button works
 * (Ui-standards). The form itself is `NewPostForm`. With no post open the
 * right panel lists the project's LinkedIn accounts (Tyler, 2 Dec 2026).
 */
export function LinkedinNewPost({
  open,
  onOpenChange,
  projectId,
  accounts,
  sources,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  accounts: Account[]
  sources: LinkedinPostSource[]
  onCreated: (id: string) => Promise<void>
}) {
  // The form stays mounted while the popover is shut, so it starts afresh only once something is made.
  const [formKey, setFormKey] = React.useState(0)
  return (
    <NewPostPopover open={open} onOpenChange={onOpenChange}>
      <div className="p-3">
        <NewPostForm
          key={formKey}
          projectId={projectId}
          accounts={accounts}
          sources={sources}
          onCreated={async (id) => {
            onOpenChange(false)
            setFormKey((count) => count + 1)
            await onCreated(id)
          }}
        />
      </div>
    </NewPostPopover>
  )
}

/**
 * What it is first, then what it is about, who posts it and what it starts
 * from, and Create at the bottom right. With something to go on, the AI
 * writes it straight away; the draft opens on the right either way.
 */
function NewPostForm({
  projectId,
  accounts,
  sources,
  onCreated,
}: {
  projectId: string
  accounts: Account[]
  sources: LinkedinPostSource[]
  onCreated: (id: string) => Promise<void>
}) {
  // The panel and the dropdown can both hold this form at once.
  const id = React.useId()
  const [kind, setKind] = React.useState<"post" | "newsletter">("post")
  const [about, setAbout] = React.useState("")
  const [accountId, setAccountId] = React.useState(NONE)
  const [source, setSource] = React.useState(NONE)
  const [busy, setBusy] = React.useState(false)

  async function create(event?: React.FormEvent) {
    event?.preventDefault()
    setBusy(true)
    try {
      const account = accountId === NONE ? null : accountId
      const from = sources.find((item) => item.source === source) ?? null
      const draft = emptyDraft(projectId, kind, account, from?.source ?? "")
      const { postRowId } = await saveLinkedinPostDraft(draft)
      if (kind === "post" && (about.trim() || from)) {
        try {
          const written = await writeLinkedinPostWords({ projectId, accountId: account, about: about.trim(), source: from?.text ?? "", repostFindId: null, groupId: "", poll: false, asPage: "" })
          await saveLinkedinPostDraft({ ...draft, postRowId, text: written.text })
        } catch (failure) {
          showErrorToast(`The draft is made, but the AI did not write it. ${getLinkedinErrorMessage(failure)}`)
        }
      }
      setAbout("")
      setAccountId(NONE)
      setSource(NONE)
      await onCreated(postRowId)
    } catch (failure) {
      showErrorToast(getLinkedinErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-4" onSubmit={create}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-kind`} hint="A repost is started from a post in To look at, with Repost with thoughts.">
          What it is
        </FieldLabel>
        <Select value={kind} onValueChange={(value) => setKind(value === "newsletter" ? "newsletter" : "post")}>
          <SelectTrigger id={`${id}-kind`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="post">{LINKEDIN_POST_KIND_WORDS.post}</SelectItem>
            <SelectItem value="newsletter">{LINKEDIN_POST_KIND_WORDS.newsletter}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {kind === "post" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <FieldLabel htmlFor={`${id}-about`} hint="A line or two. Leave it empty to write the post yourself.">
            What it is about
          </FieldLabel>
          <Input id={`${id}-about`} value={about} placeholder="Three pricing mistakes in a first SaaS" onChange={(event) => setAbout(event.target.value)} />
        </div>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-account`}>Post as</FieldLabel>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger id={`${id}-account`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Pick later</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {linkedinAccountName(account.handle)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-source`} hint="A published Medium article or a Reddit comment of yours that did well. The AI rewrites it for LinkedIn and never copies it.">
          Start from
        </FieldLabel>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger id={`${id}-source`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Nothing, start from scratch</SelectItem>
            {sources.map((item) => (
              <SelectItem key={item.source} value={item.source}>
                {item.label.slice(0, 60)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          Create {kind === "newsletter" ? "issue" : "post"}
        </Button>
      </div>
    </form>
  )
}

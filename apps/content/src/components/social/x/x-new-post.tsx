import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { NewPostPopover } from "@/components/social/new-post-popover"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getXErrorMessage, saveXPostDraft, writeXPostWords, type XPostsTab } from "@/lib/api/social/x"
import { showErrorToast } from "@/lib/toast/error-toast"

import type { XAccount } from "./x-account-picker"
import { xAccountName } from "./x-words"

const NONE = "none"

/**
 * New post as a dropdown, the way every dashboard's New button works
 * (Ui-standards). The form itself is `NewPostForm`. With no post open the
 * right panel lists the project's X accounts (Tyler, 2 Dec 2026).
 */
export function XNewPost({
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
  accounts: XAccount[]
  sources: XPostsTab["sources"]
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
 * What a new post is about first, then who posts it and what it starts from,
 * and Create post at the bottom right. With something to go on, the AI writes
 * the first post straight away; the draft opens on the right either way.
 */
function NewPostForm({
  projectId,
  accounts,
  sources,
  onCreated,
}: {
  projectId: string
  accounts: XAccount[]
  sources: XPostsTab["sources"]
  onCreated: (id: string) => Promise<void>
}) {
  // The panel and the dropdown can both hold this form at once.
  const id = React.useId()
  const [about, setAbout] = React.useState("")
  const [accountId, setAccountId] = React.useState(NONE)
  const [source, setSource] = React.useState(NONE)
  const [busy, setBusy] = React.useState(false)

  async function create(event?: React.FormEvent) {
    event?.preventDefault()
    setBusy(true)
    try {
      const account = accountId === NONE ? null : accountId
      const from = source === NONE ? "" : source
      const draft = { accountId: account, poll: null, communityId: "", source: from, scheduledFor: null }
      const { id: postId } = await saveXPostDraft({ projectId, postRowId: null, post: { ...draft, pieces: [{ text: "", pictureUrl: "" }] } })
      if (about.trim() || from) {
        try {
          const written = await writeXPostWords({ projectId, accountId: account, about: about.trim(), pieces: 1, source: from, communityId: "", poll: false })
          if (written.pieces.length) {
            await saveXPostDraft({ projectId, postRowId: postId, post: { ...draft, pieces: written.pieces.map((text) => ({ text, pictureUrl: "" })) } })
          }
        } catch (failure) {
          showErrorToast(`The draft is made, but the AI did not write it. ${getXErrorMessage(failure)}`)
        }
      }
      setAbout("")
      setAccountId(NONE)
      setSource(NONE)
      await onCreated(postId)
    } catch (failure) {
      showErrorToast(getXErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-4" onSubmit={create}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-about`} hint="A line or two. Leave it empty to write the post yourself.">
          What it is about
        </FieldLabel>
        <Input id={`${id}-about`} value={about} placeholder="Why small teams drop their task tool" onChange={(event) => setAbout(event.target.value)} />
      </div>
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
                {xAccountName(account.handle)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${id}-source`} hint="A published Medium article becomes a thread ending with its link. A Reddit comment that did well gives the AI its words.">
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
          Create post
        </Button>
      </div>
    </form>
  )
}

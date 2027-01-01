import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, PlusIcon, RefreshCwIcon, XIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { changeLinkedinGroup, getLinkedinErrorMessage, saveLinkedinBuyerTitles, type LinkedinGroupView, type LinkedinModuleView } from "@/lib/api/social/linkedin"
import { BUYER_TITLE_CHARS, MAX_BUYER_TITLES } from "@/lib/social/linkedin/options"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

type WindowProps = { projectId: string; view: LinkedinModuleView | null; onClose: () => void; onChanged: () => Promise<void> }
const NO_TITLES: string[] = []

/**
 * The project's "who we sell to" job titles (part 14): a post whose writer's
 * job title holds every word of one of them is lifted in the list and
 * carries a "Sells to" chip. Saved together with Save changes.
 */
export function BuyerTitlesDropdown({ projectId, view, onClose, onChanged }: WindowProps) {
  const titles = view?.buyerTitles ?? NO_TITLES
  const [list, setList] = React.useState(titles)
  const [typed, setTyped] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const dirty = list.join("\n") !== titles.join("\n") || Boolean(typed.trim())

  function add() {
    const words = typed.trim().replace(/\s+/g, " ")
    if (!words) {
      showErrorToast("Type a job title first, such as founder or head of marketing.")
      return
    }
    if (words.length > BUYER_TITLE_CHARS) {
      showErrorToast(`A job title here is at most ${BUYER_TITLE_CHARS} characters.`)
      return
    }
    if (list.some((have) => have.toLowerCase() === words.toLowerCase())) {
      showErrorToast(`${words} is on the list already.`)
      return
    }
    if (list.length >= MAX_BUYER_TITLES) {
      showErrorToast(`A project holds at most ${MAX_BUYER_TITLES} job titles.`)
      return
    }
    setList([...list, words])
    setTyped("")
  }

  async function save() {
    setBusy(true)
    try {
      // A title still in the box counts, so Save never drops what was typed.
      const pending = typed.trim()
      await saveLinkedinBuyerTitles(projectId, pending ? [...list, pending] : list)
      await onChanged()
      onClose()
    } catch (error) {
      showErrorToast(getLinkedinErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDropdown
      open
      title="Who we sell to"
      tip="The job titles of the people this project sells to. A post by one of them goes up the list, because a comment there is read by a buyer."
      width={WIDE_DROPDOWN}
      dirty={dirty}
      busy={busy}
      submitLabel="Save changes"
      onSubmit={() => void save()}
      onClose={onClose}
    >
      {list.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Job titles">
          {list.map((title) => (
            <li key={title} className="inline-flex items-center gap-1 rounded-md border bg-background py-0.5 pr-1 pl-2 text-sm">
              {title}
              <button
                type="button"
                aria-label={`Remove ${title}`}
                className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                onClick={() => setList(list.filter((have) => have !== title))}
              >
                <XIcon className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No titles yet. Posts are ranked by freshness, room and reach alone.</p>
      )}
      <div className="grid gap-2">
        <FieldLabel htmlFor="linkedin-buyer-title" hint="Every word must be in the writer's job title, in any order. Founder matches Co-founder and CEO.">
          Add a job title
        </FieldLabel>
        <div className="flex gap-2">
          <Input
            id="linkedin-buyer-title"
            value={typed}
            placeholder="head of marketing"
            onChange={(event) => setTyped(event.target.value)}
            // Enter adds the title; Save changes saves them all.
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              add()
            }}
          />
          <Button type="button" variant="outline" onClick={add}>
            <PlusIcon />
            Add
          </Button>
        </div>
      </div>
    </FormDropdown>
  )
}

/**
 * The project's LinkedIn groups (part 37): added by pasting the group's
 * address, its rules read by a search account and handed to the AI before it
 * writes a post there. Rules LinkedIn shows only to members can be pasted by
 * hand. Each change saves at once, so the window ends with Done.
 */
export function GroupsDropdown({ projectId, view, onClose, onChanged }: WindowProps) {
  const groups = view?.groups ?? []
  // Rules typed and not saved hold the dropdown open.
  const [typed, setTyped] = React.useState<readonly string[]>([])
  const onTyped = React.useCallback((id: string, dirty: boolean) => setTyped((ids) => (dirty ? [...ids.filter((each) => each !== id), id] : ids.filter((each) => each !== id))), [])
  const [address, setAddress] = React.useState("")
  const [busy, setBusy] = React.useState<string | null>(null)

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key)
    try {
      await action()
      await onChanged()
    } catch (error) {
      showErrorToast(getLinkedinErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const add = () => {
    if (!address.trim()) {
      showErrorToast("Paste the group's address first.")
      return
    }
    void run("add", async () => {
      const added = await changeLinkedinGroup({ change: "add", projectId, address: address.trim() })
      setAddress("")
      if (added.readRefused) showErrorToast(`Added, but its rules are not read yet. ${added.readRefused}`)
    })
  }

  return (
    <FormDropdown
      open
      title="Groups"
      tip="LinkedIn groups this project posts in. A post into a group follows the group's rules, which the rules check reads too."
      width={WIDE_DROPDOWN}
      dirty={typed.length > 0 || Boolean(address.trim())}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="linkedin-group-address">A group&apos;s address</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="linkedin-group-address"
            value={address}
            placeholder="linkedin.com/groups/1234567"
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              add()
            }}
          />
          <Button type="button" variant="outline" disabled={busy === "add"} onClick={add}>
            {busy === "add" ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
            Add
          </Button>
        </div>
      </div>
      {groups.length ? (
        groups.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            busy={busy}
            onTyped={onTyped}
            onRead={() => run(`read:${group.id}`, async () => void (await changeLinkedinGroup({ change: "read", groupRowId: group.id })))}
            onRules={(rules) =>
              run(`rules:${group.id}`, async () => {
                await changeLinkedinGroup({ change: "rules", groupRowId: group.id, rules })
              })
            }
            onRemove={() =>
              run(`remove:${group.id}`, async () => {
                await changeLinkedinGroup({ change: "remove", groupRowId: group.id })
              })
            }
          />
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No groups yet. Paste a group&apos;s address above.</p>
      )}
    </FormDropdown>
  )
}

function GroupCard({
  group,
  busy,
  onTyped,
  onRead,
  onRules,
  onRemove,
}: {
  group: LinkedinGroupView
  busy: string | null
  onTyped: (id: string, dirty: boolean) => void
  onRead: () => Promise<void>
  onRules: (rules: string) => Promise<void>
  onRemove: () => Promise<void>
}) {
  const [rules, setRules] = React.useState(group.rules)
  // Rules read again from LinkedIn replace the box's words, unless the box was
  // being changed, the way X's communities do.
  const [shownRules, setShownRules] = React.useState(group.rules)
  if (group.rules !== shownRules) {
    setShownRules(group.rules)
    if (rules === shownRules) setRules(group.rules)
  }
  const dirty = rules !== group.rules
  React.useEffect(() => {
    onTyped(group.id, dirty)
    return () => onTyped(group.id, false)
  }, [dirty, group.id, onTyped])
  const [confirmRemove, setConfirmRemove] = React.useState(false)
  const reading = group.reading || busy === `read:${group.id}`
  return (
    <section className="grid gap-3 border-t pt-4" aria-label={group.name || `Group ${group.groupId}`}>
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium">{group.name || `Group ${group.groupId}`}</h3>
        <Hint label="Open on LinkedIn">
          <Button type="button" size="icon" variant="ghost" asChild>
            <a href={group.url} target="_blank" rel="noreferrer" aria-label="Open on LinkedIn">
              <ExternalLinkIcon />
            </a>
          </Button>
        </Hint>
        <Hint label="Remove the group">
          <Button type="button" size="icon" variant="ghost" aria-label="Remove the group" disabled={busy === `remove:${group.id}`} onClick={() => setConfirmRemove(true)}>
            {busy === `remove:${group.id}` ? <Loader2Icon className="animate-spin" /> : <XIcon />}
          </Button>
        </Hint>
      </div>
        <p className="text-xs text-muted-foreground">
          {[
            group.members === null ? null : `${shortCount(group.members)} members`,
            reading ? "Reading its rules now" : group.rulesReadAt ? `Rules read ${editedWhen(group.rulesReadAt)}` : "Rules not read yet",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="grid gap-2">
          <FieldLabel htmlFor={`linkedin-group-rules-${group.id}`} hint="Read from the group's page, or pasted by hand when LinkedIn shows them only to members.">
            Its rules
          </FieldLabel>
          <Textarea id={`linkedin-group-rules-${group.id}`} value={rules} placeholder="No rules read or pasted yet" onChange={(event) => setRules(event.target.value)} />
        </div>
        {confirmRemove ? (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-md border p-2">
            <p className="min-w-0 flex-1 text-sm">Remove {group.name || "this group"}? Rules pasted by hand go with it. Nothing changes on LinkedIn.</p>
            <Button type="button" variant="outline" onClick={() => setConfirmRemove(false)}>
              Keep it
            </Button>
            <Button type="button" variant="destructive" disabled={busy === `remove:${group.id}`} onClick={() => void onRemove()}>
              {busy === `remove:${group.id}` ? <Loader2Icon className="animate-spin" /> : null}
              Remove
            </Button>
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={reading} onClick={() => void onRead()}>
            {reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            Read the rules again
          </Button>
          <Button type="button" disabled={busy === `rules:${group.id}`} onClick={() => void onRules(rules)}>
            {busy === `rules:${group.id}` ? <Loader2Icon className="animate-spin" /> : null}
            Save rules
          </Button>
        </div>
    </section>
  )
}

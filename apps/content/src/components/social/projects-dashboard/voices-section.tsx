import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { MessageSquareQuoteIcon, PlusIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { VoiceRecord } from "@/components/social/voices/voice-record"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getVoiceErrorMessage, removeVoices, saveVoice, type VoiceView } from "@/lib/api/social/voices"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import type { ProjectsSearch } from "@/lib/social/projects-dashboard-search"
import { voiceDeleteWords, voiceUsersList } from "@/lib/social/wording"

const COLUMNS = ["name", "usedBy", "changed"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "voice", many: "voices" }
const nameOf = (voice: VoiceView) => voice.name
const directionFor = (column: Column) => (column === "name" ? "asc" : "desc")

/**
 * The Voices section (Tyler, 12 Nov 2026): every voice the AI can write in,
 * named once and shared by any number of accounts on any network. Each row
 * has its name and first line, who drafts with it and when it last changed.
 * The voice opens on the right, saving as it is typed (`VoiceRecord`), in
 * place of the old window. Voices belong to no project.
 *
 * In Content it is a tab on each network of a project's page, not a section
 * of the Projects dashboard (`workspace/docs/content-app.md`, "Voices and
 * Accounts on each network"): `tabs` is then the network's own tab row, so
 * the list keeps the one header, and `onChanged` reads the voices again.
 */
export function VoicesSection({
  voices,
  search,
  frame,
  tabs,
  onChanged,
}: {
  voices: VoiceView[]
  search: Pick<ProjectsSearch, "q" | "open" | "page" | "size">
  frame: CrmFrame
  /** What the header starts with; the section's own heading when left out. */
  tabs?: React.ReactNode
  /** After a voice is made, changed or deleted; the route is read again when left out. */
  onChanged?: () => Promise<void>
}) {
  const router = useRouter()
  // Read again before a form shuts, so it never closes on the old list.
  const changed = React.useCallback((): Promise<unknown> => (onChanged ? onChanged() : router.invalidate()), [onChanged, router])
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-voices", COLUMNS, { sort: "name", direction: "asc" }, directionFor)
  const [run, busy] = useAsyncAction(getVoiceErrorMessage)
  const [creating, setCreating] = React.useState(false)
  const [newName, setNewName] = React.useState("")

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return voices
      .filter(
        (voice) =>
          !needle ||
          voice.name.toLowerCase().includes(needle) ||
          voice.voice.toLowerCase().includes(needle) ||
          voice.usedBy.some((account) => account.handle.toLowerCase().includes(needle))
      )
      .sort((a, b) => {
        if (sort === "usedBy") return (a.usedBy.length - b.usedBy.length) * sign || a.name.localeCompare(b.name)
        if (sort === "changed") return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * sign
        return a.name.localeCompare(b.name) * sign
      })
  }, [direction, q, sort, voices])
  const openVoice = voices.find((voice) => voice.id === search.open) ?? null

  const work = useRecordWork({ describeError: getVoiceErrorMessage, refresh: changed })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: openVoice !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getVoiceErrorMessage,
  })

  /** Delete, for one voice or the ticked ones. The question names who drafts with them. */
  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete voice" : "Delete voices",
      title,
      description: list.withElsewhere(voiceDeleteWords(voices.filter((voice) => ids.includes(voice.id)).flatMap((voice) => voice.usedBy))),
      describeError: getVoiceErrorMessage,
      work: () =>
        list.deleteMany(async () => {
          const { deleted } = await removeVoices(ids)
          return { done: deleted, kept: [] }
        }),
    })
  const actionsOf = (voice: VoiceView): RecordAction[] => [deleteThese([voice.id], `Delete ${voice.name}?`)]

  async function create() {
    const name = newName.trim()
    if (!name) return
    const ok = await run(async () => {
      const { id } = await saveVoice(null, { name })
      await changed()
      setOpen(id)
    })
    if (ok) {
      setCreating(false)
      setNewName("")
    }
  }

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<VoiceView, Column>
        name="content-voices"
        list={list}
        rows={shown}
        {...(tabs ? { tabs } : { heading: { icon: MessageSquareQuoteIcon, label: "Voices" } })}
        search={{ value: q, label: "Search voices by name, words or account" }}
        primary={
        <NewRecordDropdown
          label="New voice"
          open={creating}
          onOpenChange={setCreating}
          submitLabel="Create voice"
          busy={busy}
          onSubmit={() => void create()}
          trigger={
            <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="New voice">
              <PlusIcon className="size-4" />
              <span className="@max-3xl:hidden">New voice</span>
            </Button>
          }
        >
          <div className="grid gap-2">
            <Label htmlFor="new-voice-name">Name</Label>
            <Input
              id="new-voice-name"
              autoFocus
              value={newName}
              placeholder="Main voice"
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  void create()
                }
              }}
            />
          </div>
        </NewRecordDropdown>
        }
        main={{
          key: "name",
          label: "Voice",
          cell: (voice) => ({
            name: voice.name,
            lead: <MessageSquareQuoteIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            children: voice.voice ? <span className="hidden min-w-0 truncate text-xs text-muted-foreground @lg:inline">{voice.voice.split("\n")[0]}</span> : null,
          }),
        }}
        columns={[
          {
            key: "usedBy",
            label: "Used by",
            className: "hidden md:hidden @xl:table-cell",
            cellClassName: "max-w-56",
            cell: (voice) => (voice.usedBy.length ? <span className="block truncate">{voiceUsersList(voice.usedBy)}</span> : <NoneCell />),
          },
          { key: "changed", label: "Last edited", className: "hidden md:hidden @2xl:table-cell", cell: (voice) => <When at={voice.updatedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="voices" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine line="No voices yet. A voice is how the AI sounds when it drafts." action={<EmptyLineButton label="New voice" onClick={() => setCreating(true)} />} />
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Voice",
      showLabel: "Show the voice",
      content: openVoice ? (
        <VoiceRecord key={openVoice.id} voice={openVoice} actions={actionsOf(openVoice)} onSaved={() => void changed()} />
      ) : (
        <EmptyRecord
          title="Voice"
          icon={<MessageSquareQuoteIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "Make a voice with New voice to see it here."}
          hideLabel="Hide the voice"
        />
      ),
    },
  })
}

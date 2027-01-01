import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { BookmarkIcon, Building2Icon, EyeIcon, HouseIcon, StoreIcon, UserRoundIcon } from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { type RecordRow, RecordRows } from "@/components/directory/record-rows"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import {
  type AdminSavedCollection,
  type AdminSavedCollectionSummary,
  adminRemoveSavedItem,
  adminRenameSavedList,
  adminSetSavedListPublic,
  getSaveErrorMessage,
  type SaveSubject,
} from "@/lib/api/directory/saves"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

export const NAME_MAX = 80
export const SAVED_LIST_VISIBILITY = [
  { value: "public", label: "Public" },
  { value: "private", label: "Private" },
]

/** What the actions need to know of a saved list. */
export type ActionSavedList = Pick<AdminSavedCollectionSummary, "id" | "name" | "ownerId" | "ownerName" | "isPublic">

type SavedListRecordProps = {
  /** What can be done to any saved list, the same from its row. */
  actionsOf: (list: ActionSavedList) => RecordAction[]
  onSaved: () => void
}

/** One visitor's saved list on the right of the Listings dashboard: its name, who made it, and what it holds. */
export function SavedListRecord({
  listId,
  title,
  read: readList,
  work,
  onGone,
  ...rest
}: SavedListRecordProps & {
  listId: string
  /** The row's name, for the header while the record is read. */
  title: string
  /** The row's own read, which a hover may have started already. */
  read: (id: string) => Promise<AdminSavedCollection | null>
  work: RecordWork
  onGone: () => void
}) {
  const { version } = work
  // Wrapped, so a list that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readList(listId).then((record) => ({ record, version })), getSaveErrorMessage, { keys: [listId, version] })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<BookmarkIcon aria-hidden />}
        title={title}
        noun="saved list"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <SavedListForm key={`${listId}-${read.data!.version}`} list={record} {...rest} />
}

function SavedListForm({ list, actionsOf, onSaved }: SavedListRecordProps & { list: AdminSavedCollection }) {
  const navigate = useNavigate()
  const [name, setName] = React.useState(list.name)
  const [naming, setNaming] = React.useState(false)
  const [isPublic, setIsPublic] = React.useState(list.isPublic)
  const [items, setItems] = React.useState(list.items)
  const [properties, setProperties] = React.useState(list.properties)
  const [people, setPeople] = React.useState(list.people)
  const [places, setPlaces] = React.useState(list.places)
  const ready = name.trim().length > 0
  const auto = useFormAutoSave({
    value: { name: name.trim() },
    ready,
    describeError: getSaveErrorMessage,
    save: async (next) => {
      await adminRenameSavedList(list.id, next.name)
      onSaved()
    },
  })
  const setVisibility = (next: boolean) => {
    const was = isPublic
    setIsPublic(next)
    adminSetSavedListPublic(list.id, next)
      .then(onSaved)
      .catch((error: unknown) => {
        setIsPublic(was)
        showErrorToast(getSaveErrorMessage(error))
      })
  }
  // It is somebody else's list, and nothing here puts a place back, so the × asks first.
  const [taking, setTaking] = React.useState<{ title: string; what: string; takeOut: () => void } | null>(null)
  /** Out of the list at once, and back when the server refuses. */
  const takeOut = <T extends { id: string }>(was: T[], set: (rows: T[]) => void, id: string, item: SaveSubject) => {
    set(was.filter((each) => each.id !== id))
    adminRemoveSavedItem(list.id, item)
      .then(onSaved)
      .catch((error: unknown) => {
        set(was)
        showErrorToast(getSaveErrorMessage(error))
      })
  }
  const shown = name.trim() || "Untitled list"
  const total = items.length + properties.length + people.length + places.length

  return (
    <>
      <RecordFrame
        avatar={<BookmarkIcon aria-hidden />}
        title={shown}
        line={`${isPublic ? "Public" : "Private"} · ${total} saved`}
        onRename={async (next) => setName(next.slice(0, NAME_MAX))}
        hideLabel="Hide the saved list"
        status={{ label: isPublic ? "Public" : "Private", dot: STATUS_DOT[isPublic ? "live" : "quiet"] }}
        body={
          <>
            <RecordDetails storageId="saved-list-details">
              <PropertyRows>
                <PropertyTextRow
                  open={naming}
                  onOpenChange={setNaming}
                  icon={<BookmarkIcon />}
                  label="Name"
                  value={name}
                  shown={ready ? undefined : "Missing"}
                  tone={ready ? "plain" : "wrong"}
                  maxLength={NAME_MAX}
                  counted
                  onType={setName}
                />
                <PropertyMenuRow
                  icon={<EyeIcon />}
                  label="Visibility"
                  value={isPublic ? "Public" : "Private"}
                  tip="A public list has a page anybody can open. A private one is seen only by the person who made it, and by admins here."
                  options={SAVED_LIST_VISIBILITY}
                  selected={isPublic ? "public" : "private"}
                  onPick={(next) => setVisibility(next === "public")}
                />
                <PostedByLines label="Made by" postedBy={{ name: list.ownerName, email: list.ownerEmail }} />
                <PropertySaveRow state={auto.state} stopped={ready ? null : { words: "Give it a name to save", fix: () => setNaming(true) }} />
              </PropertyRows>
            </RecordDetails>
            {total ? null : <p className="text-sm text-muted-foreground">Nothing is saved in this list.</p>}
            <SavedThings
              id="saved-list-listings"
              icon={<StoreIcon />}
              title="Listings"
              rows={items.map((item) => ({ id: item.id, name: item.title, line: item.address || undefined }))}
              onOpen={({ id }) => void navigate({ to: "/admin/listings", search: { open: id } })}
              onTake={({ id, name: what }) =>
                setTaking({ title: what, what: "listing", takeOut: () => takeOut(items, setItems, id, { listingId: id }) })
              }
            />
            <SavedThings
              id="saved-list-properties"
              icon={<HouseIcon />}
              title="Properties"
              rows={properties.map((item) => ({ id: item.id, name: item.title, line: item.ended || item.price, over: Boolean(item.ended) }))}
              onOpen={({ id, over }) => void navigate({ to: "/admin/real-estate", search: { tab: over ? "ended" : undefined, open: id } })}
              onTake={({ id, name: what }) =>
                setTaking({ title: what, what: "property", takeOut: () => takeOut(properties, setProperties, id, { propertyId: id }) })
              }
            />
            <SavedThings
              id="saved-list-people"
              icon={<UserRoundIcon />}
              title="People"
              rows={people.map((item) => ({ id: item.id, name: item.name, line: item.left || item.role, over: Boolean(item.left) }))}
              onOpen={({ id, over }) => void navigate({ to: "/admin/people", search: { tab: over ? "left" : undefined, open: id } })}
              onTake={({ id, name: what }) =>
                setTaking({ title: what, what: "person's page", takeOut: () => takeOut(people, setPeople, id, { personId: id }) })
              }
            />
            <SavedThings
              id="saved-list-places"
              icon={<Building2Icon />}
              title="City tracker"
              rows={places.map((item) => ({ id: item.id, name: item.name, line: item.line }))}
              onOpen={({ id }) => void navigate({ to: "/admin/city-tracker", search: { open: id } })}
              onTake={({ id, name: what }) =>
                setTaking({ title: what, what: "place", takeOut: () => takeOut(places, setPlaces, id, { trackerPlaceId: id }) })
              }
            />
          </>
        }
        footer={
          <RecordFooter
            kind="saved-list"
            defaults={["page", "delete"]}
            label="More for this saved list"
            actions={actionsOf({ id: list.id, name: shown, ownerId: list.ownerId, ownerName: list.ownerName, isPublic })}
          />
        }
      />
      <QuestionDropdown
        open={taking !== null}
        onOpenChange={(open) => {
          if (!open) setTaking(null)
        }}
        title={`Take ${taking?.title} out of this list?`}
        description={`${list.ownerName} saved it in ${shown}. Only they can put it back. The ${taking?.what} itself stays.`}
        confirmLabel="Take it out"
        destructive
        onConfirm={() => {
          taking?.takeOut()
          setTaking(null)
        }}
      />
    </>
  )
}

/** What a saved list holds, one card a kind. Only a kind it holds is drawn, since most sites have none of the others. */
function SavedThings({
  id,
  icon,
  title,
  rows,
  onOpen,
  onTake,
}: {
  id: string
  icon: React.ReactNode
  title: string
  rows: RecordRow[]
  onOpen: (row: RecordRow) => void
  onTake: (row: RecordRow) => void
}) {
  if (!rows.length) return null
  const find = (rowId: string) => rows.find((row) => row.id === rowId)!
  return (
    <PanelCard storageId={id} icon={icon} title={title} meta={rows.length}>
      <RecordRows
        id={id}
        rows={rows}
        onOpen={(rowId) => onOpen(find(rowId))}
        onRemove={(rowId) => onTake(find(rowId))}
        removeLabel={(row) => `Take ${row.name} out of the list`}
      />
    </PanelCard>
  )
}

/** "Ana made it and loses it, and its public page stops existing. The listings in it stay." */
export const deleteSavedListWords = ({ ownerName, isPublic }: ActionSavedList) =>
  `${ownerName} made it and loses it${isPublic ? ", and its public page stops existing" : ""}. What is saved in it stays on the site.`

/** What Select's Delete says of these. */
export const deleteSavedListsWords = (count: number) =>
  `${plural(count, "The person who made it loses it", "The people who made them lose them")}, and a public one's page stops existing. What is saved in them stays on the site.`

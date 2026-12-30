import * as React from "react"

import { PersonPhoto } from "@/components/directory-people/person-photo"
import { FindRecord } from "@/components/directory/find-record"
import { OrderedRows } from "@/components/directory/ordered-rows"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import { getPersonErrorMessage, loadPeoplePage, type PersonListRow } from "@/lib/api/directory-people/people"
import { PERSON_STATUS_LABELS } from "@/lib/directory-people/person-fields"
import { useOpenPerson } from "@/components/directory-people/use-open-person"

const lineOf = (person: Pick<PickedPerson, "role" | "status">, nothing = "") =>
  [person.role || nothing, person.status === "published" ? "" : PERSON_STATUS_LABELS[person.status]].filter(Boolean).join(" · ")

const asPicked = (row: PersonListRow): PickedPerson => ({
  id: row.id,
  name: row.name,
  firstName: row.firstName,
  lastName: row.lastName,
  photo: row.photo,
  photoFocus: row.photoFocus,
  role: row.roles[0]?.name ?? "",
  color: row.roles[0]?.color ?? null,
  status: row.status,
})

/** Published people first, then drafts, so somebody just typed in can be picked before they go up. */
async function findPeople(query: string, tabs: ("published" | "draft")[]): Promise<PersonListRow[]> {
  const found = await Promise.all(
    tabs.map((tab) =>
      loadPeoplePage({ tab, q: query.trim() || undefined, sort: "name", direction: "asc", limit: 8 })
    )
  )
  return found.flatMap((page) => page.people).slice(0, 10)
}

/** A button that finds one of the site's people by name. */
export function FindPerson({
  id,
  add = "Add a person",
  open,
  onOpenChange,
  busy = false,
  picked,
  publishedOnly = false,
  onPick,
  footer,
}: {
  id: string
  /** The button's words. */
  add?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  busy?: boolean
  picked: string[]
  /** For a list that can only show people on the lists. */
  publishedOnly?: boolean
  onPick: (person: PickedPerson) => void
  footer?: (query: string) => React.ReactNode
}) {
  return (
    <FindRecord<PersonListRow>
      id={id}
      open={open}
      onOpenChange={onOpenChange}
      busy={busy}
      picked={picked}
      find={(query) => findPeople(query, publishedOnly ? ["published"] : ["published", "draft"])}
      onPick={(row) => {
        onOpenChange(false)
        onPick(asPicked(row))
      }}
      nameOf={(row) => row.name}
      note={(row, here) => (here ? "Here already" : lineOf(asPicked(row)))}
      nothing="There are no people yet."
      noMatch="Nobody has that name."
      words={{ add, label: "Find a person", placeholder: "Anna Lee" }}
      message={getPersonErrorMessage}
      footer={footer}
    />
  )
}

/** People picked for a listing or an event, dragged into the order visitors see (task people/01, Parts 10, 11 and 43). */
export function PickedPeople({
  id,
  people,
  most,
  busy = false,
  nothing,
  removeLabel,
  onOrder,
  onPick,
  onRemove,
  footer,
}: {
  id: string
  people: PickedPerson[]
  /** Left out for a list with no end. */
  most?: number
  busy?: boolean
  nothing: string
  removeLabel: (name: string) => string
  onOrder: (people: PickedPerson[]) => void
  onPick: (person: PickedPerson) => void
  onRemove: (id: string) => void
  /** Under the names found: what to do when theirs isn't there. */
  footer?: (query: string) => React.ReactNode
}) {
  const openPerson = useOpenPerson()
  const [adding, setAdding] = React.useState(false)
  const byId = new Map(people.map((person) => [person.id, person]))
  return (
    <div className="grid gap-3">
      {people.length ? (
        <OrderedRows
          id={id}
          numbered={false}
          busy={busy}
          rows={people.map((person) => ({
            id: person.id,
            name: person.name,
            line: lineOf(person, "No role yet"),
            lead: <PersonPhoto person={person} color={person.color ?? undefined} sizes="32px" className="size-8 rounded-full text-xs" />,
          }))}
          onOrder={(ids) => onOrder(ids.flatMap((each) => byId.get(each) ?? []))}
          onOpen={(each) => openPerson(each, byId.get(each)!.status)}
          onRemove={onRemove}
          removeLabel={(row) => removeLabel(row.name)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{nothing}</p>
      )}
      {most !== undefined && people.length >= most ? (
        <p className="text-sm text-muted-foreground">That is all {most}. Take somebody off to add another.</p>
      ) : (
        <FindPerson
          id={`${id}-add`}
          open={adding}
          onOpenChange={setAdding}
          busy={busy}
          picked={people.map((person) => person.id)}
          onPick={onPick}
          footer={footer}
        />
      )}
    </div>
  )
}

import { PlusIcon, UsersRoundIcon } from "lucide-react"

import { PickedPeople } from "@/components/directory-people/picked-people"
import { useOpenPerson } from "@/components/directory-people/use-open-person"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import {
  addPersonToListing,
  loadPeopleOfListing,
  savePeopleOrder,
  takePersonOffListing,
  type PickedPerson,
} from "@/lib/api/directory-people/listing-people"
import { getPersonErrorMessage, saveNewPerson } from "@/lib/api/directory-people/people"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

/** "Dr. Anna Lee" typed as one name: the last word is the last name. */
function splitName(typed: string): { firstName: string; lastName: string } {
  const words = typed.trim().split(/\s+/)
  return words.length > 1 ? { firstName: words.slice(0, -1).join(" "), lastName: words.at(-1)! } : { firstName: typed.trim(), lastName: "" }
}

/**
 * Who is at an open listing (task people/01, Parts 10 and 11): find somebody
 * to link, or make a new person with this place already on them, and drag them
 * into the order the listing's page shows them in.
 */
export function ListingPeopleCard({ listingId }: { listingId: string }) {
  const openPerson = useOpenPerson()
  const read = useLoad(() => loadPeopleOfListing(listingId), getPersonErrorMessage, { keys: [listingId] })
  const [run, busy] = useAsyncAction(getPersonErrorMessage)
  const people = read.data ?? []
  const change = (work: () => Promise<PickedPerson[]>) => void run(async () => read.setData(await work()))

  const create = (typed: string) =>
    void run(async () => {
      const made = await saveNewPerson({ ...splitName(typed), place: { listingId } })
      // They open as a draft, where the rest is filled in. Back brings this listing back as it was.
      openPerson(made.id, "draft")
    })

  return (
    <PanelCard storageId="listing-people" icon={<UsersRoundIcon />} title="People" meta={people.length || undefined}>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : read.data ? (
        <PickedPeople
          id="listing-people"
          people={people}
          busy={busy}
          nothing="Nobody yet. The people here show on the listing's page."
          removeLabel={(name) => `Take ${name} off this listing`}
          onOrder={(next) => {
            // Drawn at once in the new order, and put right by the answer.
            read.setData(next)
            void run(async () => {
              try {
                read.setData(await savePeopleOrder(listingId, next.map((person) => person.id)))
              } catch (error) {
                read.setData(people)
                throw error
              }
            })
          }}
          onPick={(person) => change(() => addPersonToListing(listingId, person.id))}
          onRemove={(id) => change(() => takePersonOffListing(listingId, id))}
          footer={(query) =>
            query.trim() ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full min-w-0 justify-start"
                disabled={busy}
                onClick={() => create(query)}
              >
                <PlusIcon className="size-4" />
                <span className="truncate">Make a new person, {query.trim()}</span>
              </Button>
            ) : null
          }
        />
      ) : null}
    </PanelCard>
  )
}

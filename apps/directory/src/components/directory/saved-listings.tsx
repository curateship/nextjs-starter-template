import * as React from "react"
import {
  BookmarkIcon,
  ExternalLinkIcon,
  HouseIcon,
  Loader2Icon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react"

import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { BrowseDirectoryButton } from "@/components/directory/browse-directory-button"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { FollowsCard } from "@/components/my-dashboard/follows-card"
import { MoveButton, MoveSavedDialog, type MovingItem } from "@/components/my-dashboard/move-saved-dialog"
import { SavedMap } from "@/components/my-dashboard/saved-map"
import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { RealEstateMailCard } from "@/components/real-estate/real-estate-mail-card"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { removePlaceFromSaved } from "@/lib/api/city-tracker/saves"
import {
  deleteMySavedList,
  getSaveErrorMessage,
  renameMySavedList,
  removeFromSaved,
  setSavedListPublic,
  type SavedCollection,
  type SavedPerson,
  type SavedProperty,
  type SavedTrackerPlace,
} from "@/lib/api/directory/saves"
import type { MyFollow } from "@/lib/api/my-dashboard/member"
import { removePersonFromSaved } from "@/lib/api/directory-people/saves"
import { removePropertyFromSaved, type SiteRealEstateMail } from "@/lib/api/real-estate/saves"
import { listOfWords } from "@/lib/directory/awards"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/** One site's part of the page: its lists, and its real estate emails. */
type SiteSection = {
  siteId: string
  collections: SavedCollection[]
  mail: SiteRealEstateMail | null
}

export function SavedListings({
  initial,
  mail,
  directoryOn,
  follows,
  mapKey,
}: {
  initial: SavedCollection[]
  /** Each site's alerts and saved-property switch. A site is here from the first alert or saved property on it. */
  mail: SiteRealEstateMail[]
  /** This address has a directory to look in, so the empty page can link to it. */
  directoryOn: boolean
  follows: MyFollow[]
  /** What the map is drawn with. Null on a site with no map set up. */
  mapKey: string | null
}) {
  const [collections, setCollections] = React.useState(initial)
  const [renaming, setRenaming] = React.useState<SavedCollection | null>(null)
  const [deleting, setDeleting] = React.useState<SavedCollection | null>(null)
  const [moving, setMoving] = React.useState<MovingItem | null>(null)
  // Kept while the window fades out, so its title never loses the name first.
  const lastDeleting = useLastValue(deleting)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)

  if (collections.length === 0 && mail.length === 0 && follows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No saved listings yet</CardTitle>
          <CardDescription>
            Open a listing in the directory and click its bookmark to keep it
            here.
          </CardDescription>
        </CardHeader>
        {directoryOn ? <BrowseDirectoryButton /> : null}
      </Card>
    )
  }

  const sites = new Map<string, SiteSection>()
  for (const collection of collections) {
    const site = sites.get(collection.siteId) ?? {
      siteId: collection.siteId,
      collections: [],
      mail: null,
    }
    site.collections.push(collection)
    sites.set(collection.siteId, site)
  }
  // A site with an alert and no list still gets its part of the page.
  for (const each of mail) {
    const site = sites.get(each.siteId) ?? {
      siteId: each.siteId,
      collections: [],
      mail: null,
    }
    site.mail = each
    sites.set(each.siteId, site)
  }
  return (
    <div className="grid gap-2 md:gap-3">
      {[...sites.values()].map(({ siteId, collections: siteCollections, mail: siteMail }) => (
        <section
          key={siteId}
          className="grid gap-2 md:gap-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="grid gap-1">
              <h2 className="text-xl font-semibold">Saved</h2>
              {siteCollections.length ? (
                <p className="text-sm text-muted-foreground">
                  Turn on a list to let anyone with your profile link see its name
                  and published listings.
                </p>
              ) : null}
            </div>
            {siteCollections.some((collection) => collection.isPublic) ? (
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <a
                    href={siteCollections[0]!.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLinkIcon /> View profile
                  </a>
                </Button>
                <CopyCodeButton
                  code={siteCollections[0]!.profileUrl}
                  words="Copy link"
                  failed="The profile link could not be copied."
                />
              </div>
            ) : null}
          </div>
          {mapKey ? <SavedMap apiKey={mapKey} collections={siteCollections} /> : null}
          {siteCollections.map((collection) => (
            <Card key={collection.id}>
              <CardHeader className="flex-row items-start justify-between gap-4">
                <div className="grid gap-1">
                  <CardTitle>{collection.name}</CardTitle>
                  <CardDescription>
                    {collection.items.length}{" "}
                    {collection.items.length === 1 ? "listing" : "listings"}
                    {collection.properties.length
                      ? `, ${collection.properties.length} ${collection.properties.length === 1 ? "property" : "properties"}`
                      : ""}
                    {collection.people.length
                      ? `, ${collection.people.length} ${collection.people.length === 1 ? "person" : "people"}`
                      : ""}
                    {collection.places.length
                      ? `, ${collection.places.length} City tracker ${collection.places.length === 1 ? "place" : "places"}`
                      : ""}
                    {/* A public list shows its listings, and nothing else in it. */}
                    {collection.isPublic ? staysOffProfile(collection) : ""}
                  </CardDescription>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Switch
                    id={`public-${collection.id}`}
                    checked={collection.isPublic}
                    disabled={busy}
                    onCheckedChange={(isPublic) =>
                      void run(async () => {
                        await setSavedListPublic({
                          workspaceId: collection.siteId,
                          collectionId: collection.id,
                          isPublic,
                        })
                        setCollections((current) =>
                          current.map((row) =>
                            row.id === collection.id
                              ? { ...row, isPublic }
                              : row
                          )
                        )
                      })
                    }
                  />
                  <label
                    htmlFor={`public-${collection.id}`}
                    className="text-sm font-medium"
                  >
                    Public
                  </label>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Edit ${collection.name}`}
                    onClick={() => setRenaming(collection)}
                  >
                    <SettingsIcon />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Delete ${collection.name}`}
                    onClick={() => setDeleting(collection)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {collection.items.length || collection.properties.length || collection.people.length || collection.places.length ? (
                  <ul className="divide-y">
                    {collection.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex min-h-12 items-center gap-3 py-2"
                      >
                        {/* The listing opens on its own site, in this tab: the
                            Back button brings the list back. A listing that was
                            unpublished or deleted never reaches this list. */}
                        <a
                          href={item.url}
                          className={`-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 hover:bg-accent/40 ${focusRing}`}
                        >
                          {item.featuredImage ? (
                            <img
                              src={item.featuredImage}
                              srcSet={mediaImageSrcSet(item.featuredImage)}
                              sizes="40px"
                              alt=""
                              loading="lazy"
                              className="size-10 shrink-0 rounded-md object-cover"
                            />
                          ) : (
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
                              <BookmarkIcon
                                className="size-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                          <span className="grid min-w-0 flex-1">
                            <span className="truncate text-sm font-medium">
                              {item.title}
                            </span>
                            {item.openText || item.address ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {[item.openText, item.address].filter(Boolean).join(" · ")}
                              </span>
                            ) : null}
                          </span>
                        </a>
                        <MoveButton
                          name={item.title}
                          listName={collection.name}
                          busy={busy}
                          onClick={() => setMoving({ from: collection, name: item.title, subject: { listingId: item.id } })}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Remove ${item.title} from ${collection.name}`}
                          onClick={() =>
                            void run(async () => {
                              await removeFromSaved({
                                workspaceId: collection.siteId,
                                collectionId: collection.id,
                                listingId: item.id,
                              })
                              setCollections((current) =>
                                current.map((row) =>
                                  row.id === collection.id
                                    ? {
                                        ...row,
                                        items: row.items.filter(
                                          (saved) => saved.id !== item.id
                                        ),
                                      }
                                    : row
                                )
                              )
                            })
                          }
                        >
                          <Trash2Icon />
                        </Button>
                      </li>
                    ))}
                    {collection.properties.map((item) => (
                      <SavedPropertyRow
                        key={item.id}
                        item={item}
                        listName={collection.name}
                        busy={busy}
                        onMove={() => setMoving({ from: collection, name: item.title, subject: { propertyId: item.id } })}
                        onRemove={() =>
                          void run(async () => {
                            await removePropertyFromSaved({
                              workspaceId: collection.siteId,
                              collectionId: collection.id,
                              propertyId: item.id,
                            })
                            setCollections((current) =>
                              current.map((row) =>
                                row.id === collection.id
                                  ? {
                                      ...row,
                                      properties: row.properties.filter(
                                        (saved) => saved.id !== item.id
                                      ),
                                    }
                                  : row
                              )
                            )
                          })
                        }
                      />
                    ))}
                    {collection.people.map((item) => (
                      <SavedPersonRow
                        key={item.id}
                        item={item}
                        listName={collection.name}
                        busy={busy}
                        onMove={() => setMoving({ from: collection, name: item.name, subject: { personId: item.id } })}
                        onRemove={() =>
                          void run(async () => {
                            await removePersonFromSaved({
                              workspaceId: collection.siteId,
                              collectionId: collection.id,
                              personId: item.id,
                            })
                            setCollections((current) =>
                              current.map((row) =>
                                row.id === collection.id
                                  ? { ...row, people: row.people.filter((saved) => saved.id !== item.id) }
                                  : row
                              )
                            )
                          })
                        }
                      />
                    ))}
                    {collection.places.map((item) => (
                      <SavedPlaceRow
                        key={item.id}
                        item={item}
                        listName={collection.name}
                        busy={busy}
                        onMove={() => setMoving({ from: collection, name: item.name, subject: { trackerPlaceId: item.id } })}
                        onRemove={() =>
                          void run(async () => {
                            await removePlaceFromSaved({
                              workspaceId: collection.siteId,
                              collectionId: collection.id,
                              trackerPlaceId: item.id,
                            })
                            setCollections((current) =>
                              current.map((row) =>
                                row.id === collection.id
                                  ? { ...row, places: row.places.filter((saved) => saved.id !== item.id) }
                                  : row
                              )
                            )
                          })
                        }
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="py-4 text-sm text-muted-foreground">
                    This saved list is empty.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
          {siteMail ? <RealEstateMailCard site={siteMail} /> : null}
        </section>
      ))}
      {follows.length ? <FollowsCard follows={follows} /> : null}
      {/* Keyed by what is moving, so its choices always start fresh. */}
      <MoveSavedDialog
        key={moving ? JSON.stringify([moving.from.id, moving.subject]) : "still"}
        item={moving}
        lists={collections}
        onClose={() => setMoving(null)}
        onMoved={setCollections}
      />
      <SavedListNameDialog
        key={renaming?.id ?? "closed"}
        collection={renaming}
        busy={busy}
        onClose={() => setRenaming(null)}
        onSave={async (name) => {
          if (!renaming) return
          const saved = await run(async () => {
            const result = await renameMySavedList({
              workspaceId: renaming.siteId,
              collectionId: renaming.id,
              name,
            })
            setCollections((current) =>
              current.map((row) =>
                row.id === renaming.id ? { ...row, name: result.name } : row
              )
            )
          })
          if (saved) setRenaming(null)
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={<WrappedTitle>Delete {lastDeleting ? quoteOneLine(lastDeleting.name) : "this saved list"}?</WrappedTitle>}
        description="The list and everything saved in it will be removed. Whatever was saved in it is not changed."
        confirmLabel="Delete saved list"
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!deleting) return
            await deleteMySavedList({
              workspaceId: deleting.siteId,
              collectionId: deleting.id,
            })
            setCollections((current) =>
              current.filter((row) => row.id !== deleting.id)
            )
            setDeleting(null)
          })
        }
      />
    </div>
  )
}

/**
 * A saved property (task real-estate/01, Part 39). One that has ended stays
 * in the list, greyed, saying Sold, Rented or No longer available where its
 * price was. Its page still opens and says the same.
 */
function SavedPropertyRow({
  item,
  listName,
  busy,
  onMove,
  onRemove,
}: {
  item: SavedProperty
  listName: string
  busy: boolean
  onMove: () => void
  onRemove: () => void
}) {
  const line = [item.ended || item.price, item.address].filter(Boolean).join(" · ")
  return (
    <li className="flex min-h-12 items-center gap-3 py-2">
      <a
        href={item.url}
        className={`-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 hover:bg-accent/40 ${focusRing} ${item.ended ? "opacity-60" : ""}`}
      >
        {item.image ? (
          <img
            src={item.image}
            srcSet={mediaImageSrcSet(item.image)}
            sizes="40px"
            alt=""
            loading="lazy"
            className="size-10 shrink-0 rounded-md object-cover"
          />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
            <HouseIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
        )}
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-sm font-medium">{item.title}</span>
          {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
        </span>
      </a>
      <MoveButton name={item.title} listName={listName} busy={busy} onClick={onMove} />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        disabled={busy}
        aria-label={`Remove ${item.title} from ${listName}`}
        onClick={onRemove}
      >
        <Trash2Icon />
      </Button>
    </li>
  )
}

/** ". Properties and people stay off your profile.", naming only what this list holds. */
function staysOffProfile({ properties, people, places }: SavedCollection): string {
  const names = [
    properties.length ? "properties" : "",
    people.length ? "people" : "",
    places.length ? "City tracker places" : "",
  ].filter(Boolean)
  if (!names.length) return ""
  const words = listOfWords(names)
  return `. ${words.charAt(0).toUpperCase()}${words.slice(1)} stay off your profile.`
}

/** A saved City tracker place (task city-tracker/01, Part 46), saying how it stands today. */
function SavedPlaceRow({
  item,
  listName,
  busy,
  onMove,
  onRemove,
}: {
  item: SavedTrackerPlace
  listName: string
  busy: boolean
  onMove: () => void
  onRemove: () => void
}) {
  return (
    <li className="flex min-h-12 items-center gap-3 py-2">
      <a
        href={item.url}
        className={`-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 hover:bg-accent/40 ${focusRing}`}
      >
        <TrackerPhoto place={item.place} sizes="40px" iconClassName="size-5" className="size-10 rounded-md" />
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-sm font-medium">{item.name}</span>
          <span className="truncate text-xs text-muted-foreground">{item.line}</span>
        </span>
      </a>
      <MoveButton name={item.name} listName={listName} busy={busy} onClick={onMove} />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        disabled={busy}
        aria-label={`Remove ${item.name} from ${listName}`}
        onClick={onRemove}
      >
        <Trash2Icon />
      </Button>
    </li>
  )
}

/**
 * A saved person (task people/01, Part 37). Somebody off the lists stays,
 * greyed, with the reason where their role was. Their page still opens and
 * says the same.
 */
function SavedPersonRow({
  item,
  listName,
  busy,
  onMove,
  onRemove,
}: {
  item: SavedPerson
  listName: string
  busy: boolean
  onMove: () => void
  onRemove: () => void
}) {
  const line = [item.left, item.role].filter(Boolean).join(" · ")
  return (
    <li className="flex min-h-12 items-center gap-3 py-2">
      <a
        href={item.url}
        className={`-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 hover:bg-accent/40 ${focusRing} ${item.left ? "opacity-60" : ""}`}
      >
        <PersonPhoto person={item} color={item.color} sizes="40px" className="size-10 rounded-full text-sm" />
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-sm font-medium">{item.name}</span>
          {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
        </span>
      </a>
      <MoveButton name={item.name} listName={listName} busy={busy} onClick={onMove} />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        disabled={busy}
        aria-label={`Remove ${item.name} from ${listName}`}
        onClick={onRemove}
      >
        <Trash2Icon />
      </Button>
    </li>
  )
}

function SavedListNameDialog({
  collection,
  busy,
  onClose,
  onSave,
}: {
  collection: SavedCollection | null
  busy: boolean
  onClose: () => void
  onSave: (name: string) => Promise<void>
}) {
  const [name, setName] = React.useState(collection?.name ?? "")
  const needed = useNeededBoxes({
    "saved-list-name": name.trim() ? undefined : "Give it a name.",
  })

  return (
    <FormDialog
      open={Boolean(collection)}
      dirty={name !== (collection?.name ?? "")}
      busy={busy}
      onClose={onClose}
    >
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Rename saved list</DialogTitle>
            <DialogDescription>
              The new name appears anywhere this list is shared.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>List name</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="saved-list-name">Name</FieldLabel>
                    <CharacterCount value={name} max={80} />
                  </div>
                  <Input
                    id="saved-list-name"
                    value={name}
                    maxLength={80}
                    disabled={busy}
                    {...needed.mark("saved-list-name")}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <BoxProblem id="saved-list-name" words={needed.words("saved-list-name")} />
                </div>
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!needed.refused()) void onSave(name.trim())
              }}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

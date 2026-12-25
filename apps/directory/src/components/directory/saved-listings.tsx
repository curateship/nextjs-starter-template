import * as React from "react"
import {
  BookmarkIcon,
  CopyIcon,
  ExternalLinkIcon,
  HouseIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react"

import { BrowseDirectoryButton } from "@/components/directory/browse-directory-button"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { RealEstateMailCard } from "@/components/real-estate/real-estate-mail-card"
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
import {
  deleteMySavedList,
  getSaveErrorMessage,
  renameMySavedList,
  removeFromSaved,
  setSavedListPublic,
  type SavedCollection,
  type SavedProperty,
} from "@/lib/api/directory/saves"
import { removePropertyFromSaved, type SiteRealEstateMail } from "@/lib/api/real-estate/saves"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One site's part of the page: its lists, and its real estate emails. */
type SiteSection = {
  siteId: string
  siteName: string
  collections: SavedCollection[]
  mail: SiteRealEstateMail | null
}

export function SavedListings({
  initial,
  mail,
  directoryOn,
}: {
  initial: SavedCollection[]
  /** Each site's alerts and saved-property switch. A site is here from the first alert or saved property on it. */
  mail: SiteRealEstateMail[]
  /** This address has a directory to look in, so the empty page can link to it. */
  directoryOn: boolean
}) {
  const [collections, setCollections] = React.useState(initial)
  const [renaming, setRenaming] = React.useState<SavedCollection | null>(null)
  const [deleting, setDeleting] = React.useState<SavedCollection | null>(null)
  // Kept while the window fades out, so its title never loses the name first.
  const lastDeleting = useLastValue(deleting)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)

  if (collections.length === 0 && mail.length === 0) {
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
      siteName: collection.siteName,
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
      siteName: each.siteName,
      collections: [],
      mail: null,
    }
    site.mail = each
    sites.set(each.siteId, site)
  }
  return (
    <div className="grid gap-2 md:gap-3">
      {[...sites.values()].map(({ siteId, siteName, collections: siteCollections, mail: siteMail }) => (
        <section
          key={siteId}
          className="grid gap-2 md:gap-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="grid gap-1">
              {/* h2: a person with lists on two sites gets one heading per
                  site, and a page has one h1. */}
              <h2 className="text-xl font-semibold">
                {siteName}
              </h2>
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
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(siteCollections[0]!.profileUrl)
                      .catch(() =>
                        showErrorToast("The profile link could not be copied.")
                      )
                  }}
                >
                  <CopyIcon /> Copy link
                </Button>
              </div>
            ) : null}
          </div>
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
                    {/* A public list shows its listings and never its properties. */}
                    {collection.isPublic && collection.properties.length
                      ? ". Properties stay off your profile."
                      : ""}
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
                {collection.items.length || collection.properties.length ? (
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
                            {item.address ? (
                              <span className="truncate text-xs text-muted-foreground">
                                {item.address}
                              </span>
                            ) : null}
                          </span>
                        </a>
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
        description="The list and everything saved in it will be removed. The listings and properties themselves are not changed."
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
  onRemove,
}: {
  item: SavedProperty
  listName: string
  busy: boolean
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
  const [attempted, setAttempted] = React.useState(false)
  const valid = Boolean(name.trim())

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
                    aria-invalid={attempted && !valid}
                    onChange={(event) => setName(event.target.value)}
                  />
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
                setAttempted(true)
                if (!valid) {
                  showErrorToast("Give the saved list a name.")
                  return
                }
                void onSave(name.trim())
              }}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { CategoryPicker } from "@/components/directory/category-picker"
import { PostSettingsCards } from "@/components/posts/post-settings-cards"
import { TrackerSettingsCard } from "@/components/city-tracker/tracker-settings-card"
import { PeopleSettingsCard } from "@/components/directory-people/people-settings-card"
import { RealEstateSettingsCard } from "@/components/real-estate/real-estate-settings-card"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { CollapsibleSettingsSection } from "@/components/directory/collapsible-settings-section"
import { SecretKeyField } from "@/components/settings/secret-key-field"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  clearPublicPages,
  getClearPublicPagesErrorMessage,
  saveBrowseCategories,
  getDirectorySettingsErrorMessage,
  loadDirectorySettings,
  saveBrowseSettings,
  saveJobPayRequired,
  saveMapEnabled,
  saveNeighbourhoodCategory,
  saveOwnerMessagesEnabled,
  savePostCoverImage,
  saveTimeZone,
  type DirectoryBrowseSettingsInput,
  type DirectorySettings as DirectorySettingsValue,
} from "@/lib/api/directory/settings"
import {
  saveGeocodingKey,
  saveMapDisplayKey,
} from "@/lib/api/directory/geocoding-settings"
import {
  DIRECTORY_SORTS,
  DIRECTORY_SORT_LABELS,
  type DirectoryDefaultSort,
} from "@/lib/directory/public-search"
import { loadCategories, type Category } from "@/lib/api/directory/categories"
import type { DirectoryCategorySource } from "@/lib/directory/category-cards"
import { timeZoneChoices, zoneChoiceText } from "@/lib/events/event-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { useLoad } from "@/lib/hooks/use-load"
import { useErrorToast } from "@/lib/toast/error-toast"

/**
 * "No labels" needs a value of its own: a Select cannot hold an empty string,
 * and the setting's own empty value is exactly what this choice means.
 */
const NO_NEIGHBOURHOOD = "none"

/**
 * What `SecretKeyField` says about a saved key, from the "••••abcd" the
 * server hands back; nothing saved reads "Not set".
 */
function keyStatus(masked: string | null) {
  return masked ? { configured: true, unreadable: false, maskedKey: masked } : undefined
}

export function DirectorySettings() {
  const [settings, setSettings] = React.useState<DirectorySettingsValue | null>(
    null
  )
  const [pageSize, setPageSize] = React.useState("")
  const [geocodingKey, setGeocodingKey] = React.useState("")
  const [savedGeocodingKey, setSavedGeocodingKey] = React.useState<
    string | null
  >(null)
  const [mapKey, setMapKey] = React.useState("")
  const [savedMapKey, setSavedMapKey] = React.useState<string | null>(null)
  const [save, saving] = useAsyncAction(getDirectorySettingsErrorMessage)
  const [clearCache, clearingCache] = useAsyncAction(
    getClearPublicPagesErrorMessage
  )
  const saveQueue = React.useRef(Promise.resolve(true))
  const boxes = useLeftBoxes<"title" | "size">()

  const read = useLoad(
    loadDirectorySettings,
    () => "The directory settings could not be loaded.",
    {
      onLoad: (loadedSettings) => {
        setSettings(loadedSettings)
        setPageSize(String(loadedSettings.pageSize))
        setSavedGeocodingKey(loadedSettings.geocodingKeyStatus)
        setSavedMapKey(loadedSettings.mapKeyStatus)
      },
    }
  )
  // Read beside the settings rather than inside the card below: the card is
  // collapsed to begin with, and a picker that fetched on first open would
  // show an empty list for a moment every time.
  const readCategories = useLoad(
    loadCategories,
    () => "The categories could not be loaded."
  )
  useErrorToast(readCategories.error, readCategories.retry)
  const categories: Category[] = readCategories.data ?? []

  const persist = React.useCallback(
    (next: DirectoryBrowseSettingsInput) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveBrowseSettings(next))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistBrowseCategories = React.useCallback(
    (next: {
      browseCategoriesEnabled: boolean
      browseCategorySource: DirectoryCategorySource
      browsePickedCategoryIds: string[]
    }) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveBrowseCategories(next))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  /**
   * A pasted key, saved in turn with every other change on this card so one
   * typed while another saves is never dropped. The box empties at once, so
   * Enter and then leaving the box save it once, and gets the key back if the
   * save fails.
   */
  const persistKey = React.useCallback(
    (
      key: string,
      setTyped: (value: string) => void,
      send: (key: string) => Promise<unknown>,
      setSaved: (masked: string) => void
    ) => {
      setTyped("")
      const queued = saveQueue.current.then(() =>
        save(() => send(key)).then((saved) => {
          if (saved) setSaved(`••••${key.slice(-4)}`)
          else setTyped(key)
          return saved
        })
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistNeighbourhood = React.useCallback(
    (neighbourhoodCategoryId: string) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveNeighbourhoodCategory(neighbourhoodCategoryId))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistPostCoverImage = React.useCallback(
    (postCoverImage: boolean) => {
      const queued = saveQueue.current.then(() =>
        save(() => savePostCoverImage(postCoverImage))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistOwnerMessages = React.useCallback(
    (ownerMessagesEnabled: boolean) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveOwnerMessagesEnabled(ownerMessagesEnabled))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistJobPayRequired = React.useCallback(
    (jobPayRequired: boolean) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveJobPayRequired(jobPayRequired))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  const persistTimeZone = React.useCallback(
    (timeZone: string) => {
      const queued = saveQueue.current.then(() =>
        save(() => saveTimeZone(timeZone))
      )
      saveQueue.current = queued
      return queued
    },
    [save]
  )

  // Only a category with children can name neighbourhoods, so a leaf is not
  // offered — picking one would label nothing.
  const parentCategories = categories.filter((category) =>
    categories.some((child) => child.parentId === category.id)
  )

  const pageNumber = Number(pageSize)
  const pageSizeInvalid =
    Boolean(settings) &&
    (!Number.isInteger(pageNumber) || pageNumber < 6 || pageNumber > 48)
  const problems = boxes.shown({
    ...(settings && !settings.browseTitle.trim() ? { title: "Give the page a title." } : {}),
    ...(pageSizeInvalid ? { size: "It has to be a whole number from 6 to 48." } : {}),
  })
  /** What a box says about itself: red, with the reason under it read out with it. */
  const marked = (box: "title" | "size", id: string) => ({
    "aria-invalid": Boolean(problems[box]) || undefined,
    "aria-describedby": problems[box] ? `${id}-problem` : undefined,
  })

  if (!settings) {
    return (
      <CardGroup>
        <Card>
          <CardContent>
            {read.error ? (
              <ErrorRow message={read.error} onRetry={read.retry} />
            ) : (
              <LoadingRow label="Loading directory settings…" />
            )}
          </CardContent>
        </Card>
      </CardGroup>
    )
  }

  return (
    <CardGroup>
      <CollapsibleSettingsCard
        storageId="directory-browse"
        title="Directory page"
        description="The page that lists every place on this website, at /directory: what it is called, how many listings a page holds, the order they come in, the row of category cards at the top, the map, and the search by town or postal code."
        contentClassName="space-y-6"
      >
        <div className="space-y-4">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="directory-browse-title">Page title</FieldLabel>
              <CharacterCount value={settings.browseTitle} max={120} />
            </div>
            <Input
              id="directory-browse-title"
              value={settings?.browseTitle ?? ""}
              disabled={!settings}
              maxLength={120}
              {...marked("title", "directory-browse-title")}
              onChange={(event) => {
                if (settings) {
                  setSettings({ ...settings, browseTitle: event.target.value })
                }
              }}
              onBlur={() => {
                boxes.leave("title")
                if (settings.browseTitle.trim()) void persist(settings)
              }}
            />
            <BoxProblem id="directory-browse-title" words={problems.title} />
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="directory-browse-intro">
                Introduction
              </FieldLabel>
              <CharacterCount value={settings.browseIntro} max={500} />
            </div>
            <Textarea
              id="directory-browse-intro"
              value={settings?.browseIntro ?? ""}
              disabled={!settings}
              maxLength={500}
              rows={3}
              onChange={(event) => {
                if (settings) {
                  setSettings({ ...settings, browseIntro: event.target.value })
                }
              }}
              onBlur={() => {
                if (settings) void persist(settings)
              }}
            />
          </div>

          <div className="grid max-w-40 gap-2">
            <FieldLabel
              htmlFor="directory-page-size"
              hint="Choose between 6 and 48 listings per page."
            >
              Listings per page
            </FieldLabel>
            <Input
              id="directory-page-size"
              type="number"
              min={6}
              max={48}
              value={pageSize}
              disabled={!settings}
              {...marked("size", "directory-page-size")}
              onChange={(event) => setPageSize(event.target.value)}
              onBlur={() => {
                boxes.leave("size")
                if (pageSizeInvalid) return
                const next = { ...settings, pageSize: pageNumber }
                setSettings(next)
                void persist(next)
              }}
            />
            <BoxProblem id="directory-page-size" words={problems.size} />
          </div>
        </div>

        <CollapsibleSettingsSection
          storageId="directory-ordering"
          title="Listing order"
          description="The order the browse page and every category page start in."
        >
          <div className="space-y-4">
            <div className="grid max-w-xs gap-2">
              <FieldLabel htmlFor="directory-default-sort">
                Default order
              </FieldLabel>
              <Select
                value={settings?.defaultSort}
                disabled={!settings || saving}
                onValueChange={(value) => {
                  if (!settings) return
                  const previous = settings
                  const next = {
                    ...settings,
                    defaultSort: value as DirectoryDefaultSort,
                  }
                  setSettings(next)
                  void persist(next).then((saved) => {
                    if (!saved) {
                      setSettings((current) =>
                        current
                          ? { ...current, defaultSort: previous.defaultSort }
                          : current
                      )
                    }
                  })
                }}
              >
                <SelectTrigger id="directory-default-sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIRECTORY_SORTS.filter((sort) => sort !== "distance").map(
                    (sort) => (
                      <SelectItem key={sort} value={sort}>
                        {DIRECTORY_SORT_LABELS[sort]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="directory-featured-first"
                checked={settings?.featuredFirst ?? false}
                disabled={!settings || saving}
                onCheckedChange={(featuredFirst) => {
                  if (!settings) return
                  const previous = settings
                  const next = { ...settings, featuredFirst }
                  setSettings(next)
                  void persist(next).then((saved) => {
                    if (!saved) {
                      setSettings((current) =>
                        current
                          ? {
                              ...current,
                              featuredFirst: previous.featuredFirst,
                            }
                          : current
                      )
                    }
                  })
                }}
              />
              <FieldLabel
                htmlFor="directory-featured-first"
                hint="When off, featured listings follow the same order as everything else."
              >
                Show featured listings first
              </FieldLabel>
            </div>
          </div>
        </CollapsibleSettingsSection>

        <CollapsibleSettingsSection
          storageId="directory-browse-categories"
          title="Category cards"
          description="A row of category cards at the top of the page, each with its photo and how many listings are under it."
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Switch
                id="directory-browse-categories"
                checked={settings.browseCategoriesEnabled}
                disabled={saving}
                onCheckedChange={(browseCategoriesEnabled) => {
                  const previous = settings.browseCategoriesEnabled
                  setSettings({ ...settings, browseCategoriesEnabled })
                  void persistBrowseCategories({
                    browseCategoriesEnabled,
                    browseCategorySource: settings.browseCategorySource,
                    browsePickedCategoryIds: settings.browsePickedCategoryIds,
                  }).then((saved) => {
                    if (!saved) {
                      setSettings((current) =>
                        current
                          ? { ...current, browseCategoriesEnabled: previous }
                          : current
                      )
                    }
                  })
                }}
              />
              <FieldLabel
                htmlFor="directory-browse-categories"
                hint="The cards only show when nothing is searched or filtered, so they never sit on top of somebody's results."
              >
                Show category cards on the browse page
              </FieldLabel>
            </div>

            {settings.browseCategoriesEnabled ? (
              <CategoryPicker
                idPrefix="directory-browse-categories"
                categories={categories}
                source={settings.browseCategorySource}
                pickedIds={settings.browsePickedCategoryIds}
                disabled={saving}
                onSourceChange={(browseCategorySource) => {
                  const next = { ...settings, browseCategorySource }
                  setSettings(next)
                  // A switch to hand-picked with nothing picked yet is refused by
                  // the server, so it is not sent until there is something to send.
                  if (
                    browseCategorySource === "top-level" ||
                    next.browsePickedCategoryIds.length
                  ) {
                    void persistBrowseCategories({
                      browseCategoriesEnabled: next.browseCategoriesEnabled,
                      browseCategorySource,
                      browsePickedCategoryIds: next.browsePickedCategoryIds,
                    })
                  }
                }}
                onPickedChange={(browsePickedCategoryIds) => {
                  const next = { ...settings, browsePickedCategoryIds }
                  setSettings(next)
                  if (browsePickedCategoryIds.length) {
                    void persistBrowseCategories({
                      browseCategoriesEnabled: next.browseCategoriesEnabled,
                      browseCategorySource: next.browseCategorySource,
                      browsePickedCategoryIds,
                    })
                  }
                }}
              />
            ) : null}
          </div>
        </CollapsibleSettingsSection>

        <CollapsibleSettingsSection
          storageId="directory-map"
          title="Map"
          description="A map button beside the results, showing the same listings as pins."
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Switch
                id="directory-map-enabled"
                checked={settings.mapEnabled}
                disabled={saving}
                onCheckedChange={(mapEnabled) => {
                  const previous = settings.mapEnabled
                  setSettings({ ...settings, mapEnabled })
                  void save(() => saveMapEnabled(mapEnabled)).then((saved) => {
                    if (!saved) {
                      setSettings((current) =>
                        current ? { ...current, mapEnabled: previous } : current
                      )
                    }
                  })
                }}
              />
              <FieldLabel
                htmlFor="directory-map-enabled"
                hint="Off means no map button anywhere, which is how every site starts."
              >
                Offer a map on the browse page
              </FieldLabel>
            </div>

            <div className="max-w-md">
              <SecretKeyField
                id="directory-map-key"
                label="Map display key"
                hint="Enable the Maps JavaScript API in Google Cloud, then restrict this key to this site's web address. It is encrypted here and only its last four characters are shown again."
                secret={keyStatus(savedMapKey)}
                saved={Boolean(savedMapKey)}
                placeholder="Paste your Maps JavaScript key"
                value={mapKey}
                onChange={setMapKey}
                onCommit={() => {
                  const key = mapKey.trim()
                  if (!key) return
                  void persistKey(key, setMapKey, saveMapDisplayKey, setSavedMapKey)
                }}
              >
                {savedMapKey ? null : (
                  /*
                   * Said here rather than left to be discovered on the public
                   * page. With the switch on and no key there is no map button
                   * at all, and an admin who is not told why will reasonably
                   * think it is broken.
                   */
                  <p className="text-sm text-muted-foreground">
                    No map key yet, so no map button appears even with the
                    switch on. This is a second key, not the Search by town
                    key, on purpose: a key a browser may use has to be locked
                    to your web address, and a key locked that way is refused
                    by the place search.
                  </p>
                )}
              </SecretKeyField>
            </div>
          </div>
        </CollapsibleSettingsSection>

        <CollapsibleSettingsSection
          storageId="directory-near-me"
          title="Search by town or postal code"
          description="Lets a visitor find the listings nearest a place they name. The same key fills in a listing's map pin from its street address."
        >
          <div className="space-y-4">
            <div className="max-w-md">
              <SecretKeyField
                id="directory-geocoding-key"
                label="Google Maps API key"
                hint="Enable Google Geocoding API and billing in Google Cloud first. This key is encrypted and only its last four characters are shown again."
                secret={keyStatus(savedGeocodingKey)}
                saved={Boolean(savedGeocodingKey)}
                placeholder="Paste your Google Maps API key"
                value={geocodingKey}
                onChange={setGeocodingKey}
                onCommit={() => {
                  const key = geocodingKey.trim()
                  if (!key) return
                  void persistKey(key, setGeocodingKey, saveGeocodingKey, setSavedGeocodingKey)
                }}
              />
            </div>
          </div>
        </CollapsibleSettingsSection>
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="directory-neighbourhood"
        title="Listing pages"
        description="One listing's own page, and the cards that lead to it from everywhere else."
        contentClassName="space-y-6"
      >
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="directory-neighbourhood-category"
            hint="Only the children of this category are labelled. Every other category a listing is in is left off the card."
          >
            Neighbourhoods come from
          </FieldLabel>
          <Select
            value={settings.neighbourhoodCategoryId || NO_NEIGHBOURHOOD}
            disabled={saving}
            onValueChange={(value) => {
              const neighbourhoodCategoryId =
                value === NO_NEIGHBOURHOOD ? "" : value
              const previous = settings.neighbourhoodCategoryId
              setSettings({ ...settings, neighbourhoodCategoryId })
              void persistNeighbourhood(neighbourhoodCategoryId).then(
                (saved) => {
                  if (!saved) {
                    setSettings((current) =>
                      current
                        ? { ...current, neighbourhoodCategoryId: previous }
                        : current
                    )
                  }
                }
              )
            }}
          >
            <SelectTrigger
              id="directory-neighbourhood-category"
              className="w-full sm:w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_NEIGHBOURHOOD}>No labels</SelectItem>
              {parentCategories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SettingsSwitchRow
          id="directory-owner-messages"
          checked={settings.ownerMessagesEnabled}
          disabled={saving}
          label="Let visitors message owners"
          hint="Adds “Message the owner” to every listing with an approved claim. The message is emailed to the owner, who replies straight to the visitor. The owner's address is never shown, and the visitor's name, address and words are kept for 30 days."
          onCheckedChange={(ownerMessagesEnabled) => {
            const previous = settings.ownerMessagesEnabled
            setSettings({ ...settings, ownerMessagesEnabled })
            void persistOwnerMessages(ownerMessagesEnabled).then((saved) => {
              if (!saved) {
                setSettings((current) =>
                  current
                    ? { ...current, ownerMessagesEnabled: previous }
                    : current
                )
              }
            })
          }}
        />
      </CollapsibleSettingsCard>

      <PostSettingsCards
        cover={
          <SettingsSwitchRow
            id="directory-post-cover-image"
            checked={settings.postCoverImage}
            disabled={saving}
            label="Show the cover image at the top of a post"
            hint="A video in the photo's place follows this switch too. The cards that lead to the post keep their photo either way."
            onCheckedChange={(postCoverImage) => {
              const previous = settings.postCoverImage
              setSettings({ ...settings, postCoverImage })
              void persistPostCoverImage(postCoverImage).then((saved) => {
                if (!saved) {
                  setSettings((current) =>
                    current ? { ...current, postCoverImage: previous } : current
                  )
                }
              })
            }}
          />
        }
      />

      <CollapsibleSettingsCard
        storageId="directory-time-zone"
        title="Events and deals pages"
        description="The two pages that run on a clock. The zone below is the one their times are read in and the one that decides when an event or a deal is over."
        contentClassName="space-y-6"
      >
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="directory-time-zone"
            hint="Changing it keeps each event's day and clock time as written and reads them in the new zone. It also decides when an event counts as over, and the event page names it beside the times."
          >
            Time zone
          </FieldLabel>
          <Select
            value={settings.timeZone}
            disabled={saving}
            onValueChange={(timeZone) => {
              const previous = settings.timeZone
              setSettings({ ...settings, timeZone })
              void persistTimeZone(timeZone).then((saved) => {
                if (!saved) {
                  setSettings((current) =>
                    current ? { ...current, timeZone: previous } : current
                  )
                }
              })
            }}
          >
            <SelectTrigger
              id="directory-time-zone"
              className="w-full sm:w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {timeZoneChoices(settings.timeZone).map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {zoneChoiceText(zone)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="directory-jobs"
        title="Jobs"
        description="The jobs you add and the ones owners send you."
        contentClassName="space-y-6"
      >
        <SettingsSwitchRow
          id="directory-job-pay-required"
          checked={settings.jobPayRequired}
          disabled={saving}
          label="Pay must be shown"
          hint="With this on, a job without its pay can't be sent or published. Ontario requires pay on job ads from employers with 25 or more people. Jobs already open stay open."
          onCheckedChange={(jobPayRequired) => {
            const previous = settings.jobPayRequired
            setSettings({ ...settings, jobPayRequired })
            void persistJobPayRequired(jobPayRequired).then((saved) => {
              if (!saved) {
                setSettings((current) =>
                  current ? { ...current, jobPayRequired: previous } : current
                )
              }
            })
          }}
        />
      </CollapsibleSettingsCard>

      <PeopleSettingsCard />

      <TrackerSettingsCard />

      <RealEstateSettingsCard />

      <CollapsibleSettingsCard
        storageId="directory-cache"
        title="Every public page"
        description="This site's public pages are remembered for two minutes at a time so a busy page is not rebuilt for every visitor. Saving a listing, a person, a City tracker place, an event, a deal, a job, a post or a home page row already forgets them."
      >
        <Button
          type="button"
          variant="outline"
          disabled={clearingCache}
          onClick={() => {
            void clearCache(async () => {
              await clearPublicPages()
            })
          }}
        >
          {clearingCache ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : null}
          Clear cached pages
        </Button>
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}

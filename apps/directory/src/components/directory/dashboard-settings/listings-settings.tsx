import * as React from "react"
import { ArrowDownUpIcon, BadgeCheckIcon, EraserIcon, FileTextIcon, HeadingIcon, LayoutDashboardIcon, LayoutGridIcon, MapIcon, MapPinIcon, MapPinnedIcon, MessageCircleIcon, PanelTopIcon, TagIcon } from "lucide-react"

import { CategoryPicker } from "@/components/directory/category-picker"
import { ClaimSettings } from "@/components/directory/listings-dashboard/claim-settings"
import { GoogleKey } from "@/components/directory/dashboard-settings/google-key"
import { CheckedBox, PageRow, PageWordsRow, SignUpBoxRow, TimeZoneRow, WrappingBox } from "@/components/directory/dashboard-settings/shared-rows"
import { SettingRows, SettingToggles, useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { MenuActionRow, MenuBand, MenuChoiceRow, MenuSwitchRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { LimitedField, SettingView, TickField } from "@/components/shared/notes/setting-view"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  clearPublicPages,
  getClearPublicPagesErrorMessage,
  getDirectorySettingsErrorMessage,
  saveBadgeSettings,
  saveBrowseCategories,
  saveBrowseSettings,
  saveMapEnabled,
  saveNeighbourhoodCategory,
  saveOwnerMessagesEnabled,
  type DirectoryBrowseSettingsInput,
} from "@/lib/api/directory/settings"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { DIRECTORY_SORT_LABELS, DIRECTORY_SORTS, type DirectoryDefaultSort } from "@/lib/directory/public-search"
import { STARTING_BROWSE_TITLE } from "@/lib/directory/setting-words"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"

/** Listings' own rows of its ⋮: claiming, the site's time zone and its cached pages. */
export function ListingsSettings() {
  return (
    <SettingRows>
      {() => (
        <>
          <ClaimSettings />
          <TimeZoneRow />
          <CachedPagesRow />
        </>
      )}
    </SettingRows>
  )
}

/** The Directory page, one listing's page, and the two pages that have no dashboard of their own. */
export function ListingsToggles() {
  return (
    <SettingToggles>
      {(settings) => (
        <>
          <MenuBand storageId="listings-directory-page" icon={<PanelTopIcon />} title="Directory page">
            <PageRow path="/directory" name="Directory" />
            <DirectoryTitleRow settings={settings} />
            <ListingOrderRow settings={settings} />
            <CategoryCardsRow settings={settings} />
            <MapRow settings={settings} />
            <TownSearchRow settings={settings} />
          </MenuBand>
          <MenuBand storageId="listings-listing-pages" icon={<FileTextIcon />} title="Listing pages">
            <NeighbourhoodRow settings={settings} />
            <ListingSwitches settings={settings} />
          </MenuBand>
          <MenuBand storageId="listings-deals-and-awards" icon={<TagIcon />} title="Deals and awards">
            <PageWordsRow id="deals-title" page="deals" label="Deals title and intro" />
            <SignUpBoxRow id="deals-box" place="deals" label="Deals sign-up box" />
            <PageWordsRow id="awards-title" page="awards" label="Awards title and intro" />
          </MenuBand>
          <MenuBand storageId="listings-front-dashboards" icon={<LayoutDashboardIcon />} title="Member and business dashboards">
            <PageWordsRow
              id="member-title"
              page="my"
              label="Member title and intro"
              tip="The heading of a member's own dashboard. {name} is their first name. For a Help entry on both dashboards, write a page at /help in Admin, Pages."
            />
            <PageWordsRow
              id="business-title"
              page="my-business"
              label="Business title and intro"
              tip="The title shows over the business's name, which is always there. For a Help entry on both dashboards, write a page at /help in Admin, Pages."
            />
          </MenuBand>
        </>
      )}
    </SettingToggles>
  )
}

type Row = { settings: SiteSettings }

/** Forgets every public page's two-minute copy. What it says goes when the ⋮ closes (Part 38). */
function CachedPagesRow() {
  const [cleared, setCleared] = React.useState(false)
  const [run, busy] = useAsyncAction(getClearPublicPagesErrorMessage)
  return (
    <MenuActionRow
      id="cached-pages"
      icon={<EraserIcon />}
      label="Clear cached pages"
      tip="Every public page of the site, not only the Directory's. Each is remembered for two minutes, so a busy one isn't rebuilt for every visitor. Saving anything on a dashboard clears them already."
      value={busy ? "Clearing…" : cleared ? "Cleared just now" : ""}
      busy={busy}
      onClick={() => {
        setCleared(false)
        void run(async () => {
          await clearPublicPages()
        }).then(setCleared)
      }}
    />
  )
}

/** The five answers one save holds, as they are now. */
const browseAnswers = ({ pageSize, defaultSort, browseTitle, browseIntro, featuredFirst }: SiteSettings["directory"]): DirectoryBrowseSettingsInput => ({
  pageSize,
  defaultSort,
  browseTitle,
  browseIntro,
  featuredFirst,
})

function useBrowseSave() {
  const { data, save } = useSiteSettings()
  return (part: Partial<DirectoryBrowseSettingsInput>) => {
    if (!data) return Promise.resolve()
    return save({ directory: part }, () => saveBrowseSettings({ ...browseAnswers(data.directory), ...part }))
  }
}

const BROWSE_TITLE_MAX = 120
const BROWSE_INTRO_MAX = 500

function DirectoryTitleRow({ settings }: Row) {
  return (
    <MenuViewRow
      id="title"
      icon={<HeadingIcon />}
      label="Title and intro"
      value={settings.directory.browseTitle}
      view={(leave) => <DirectoryTitleView settings={settings} onLeave={leave} />}
    />
  )
}

function DirectoryTitleView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const save = useBrowseSave()
  const [draft, setDraft] = React.useState(() => ({ title: settings.directory.browseTitle, intro: settings.directory.browseIntro }))
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => save({ browseTitle: typed.title.trim() || STARTING_BROWSE_TITLE, browseIntro: typed.intro.trim() }),
    describeError: getDirectorySettingsErrorMessage,
  })
  const title = draft.title.trim()
  return (
    <SettingView
      title="Title and intro"
      tip="The title is also the page's name on Google and in the browser's tab. The page's address stays /directory."
      state={state}
      onLeave={onLeave}
    >
      <LimitedField
        id="directory-title"
        label="Title"
        value={draft.title}
        max={BROWSE_TITLE_MAX}
        onPutBack={title && title !== STARTING_BROWSE_TITLE ? () => setDraft({ ...draft, title: STARTING_BROWSE_TITLE }) : undefined}
      >
        <Input
          id="directory-title"
          maxLength={BROWSE_TITLE_MAX}
          placeholder={STARTING_BROWSE_TITLE}
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
      </LimitedField>
      <LimitedField id="directory-intro" label="Introduction" value={draft.intro} max={BROWSE_INTRO_MAX}>
        <WrappingBox id="directory-intro" max={BROWSE_INTRO_MAX} placeholder="None" rows={4} value={draft.intro} onChange={(intro) => setDraft({ ...draft, intro })} />
      </LimitedField>
    </SettingView>
  )
}

function ListingOrderRow({ settings }: Row) {
  return (
    <MenuViewRow
      id="order"
      icon={<ArrowDownUpIcon />}
      label="Listing order"
      value={DIRECTORY_SORT_LABELS[settings.directory.defaultSort]}
      view={(leave) => <ListingOrderView settings={settings} onLeave={leave} />}
    />
  )
}

const PAGE_SIZE = { min: 6, max: 48 }

function ListingOrderView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const save = useBrowseSave()
  const { directory } = settings
  const [draft, setDraft] = React.useState(() => ({
    defaultSort: directory.defaultSort,
    featuredFirst: directory.featuredFirst,
    size: String(directory.pageSize),
  }))
  const size = Number(draft.size)
  const wrong = draft.size.trim() && Number.isInteger(size) && size >= PAGE_SIZE.min && size <= PAGE_SIZE.max ? null : "It has to be a whole number from 6 to 48."
  const [left, setLeft] = React.useState(false)
  const { state } = useFormAutoSave({
    // A wrong number never holds the other two back: they are saved with the last good one.
    value: { defaultSort: draft.defaultSort, featuredFirst: draft.featuredFirst, pageSize: wrong ? directory.pageSize : size },
    ready: true,
    save,
    describeError: getDirectorySettingsErrorMessage,
  })
  const problem = left && wrong ? wrong : undefined
  return (
    <SettingView
      title="Listing order"
      tip="How the Directory page and every category page start."
      state={wrong ? { blocked: "The number isn't saved" } : state}
      onLeave={onLeave}
      onSubmit={() => (wrong ? setLeft(true) : onLeave())}
    >
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="directory-sort">Order</FieldLabel>
        <Select value={draft.defaultSort} onValueChange={(value) => setDraft({ ...draft, defaultSort: value as DirectoryDefaultSort })}>
          <SelectTrigger id="directory-sort" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DIRECTORY_SORTS.filter((sort) => sort !== "distance").map((sort) => (
              <SelectItem key={sort} value={sort}>
                {DIRECTORY_SORT_LABELS[sort]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <TickField id="directory-featured-first" checked={draft.featuredFirst} onChange={(featuredFirst) => setDraft({ ...draft, featuredFirst })}>
        Show featured listings first
      </TickField>
      <CheckedBox
        id="directory-page-size"
        name="Listings per page"
        hint={`From ${PAGE_SIZE.min} to ${PAGE_SIZE.max}.`}
        numeric
        value={draft.size}
        problem={problem}
        onChange={(size) => setDraft({ ...draft, size })}
        onLeave={() => setLeft(true)}
      />
    </SettingView>
  )
}

function CategoryCardsRow({ settings }: Row) {
  const { browseCategoriesEnabled: on, browseCategorySource: source, browsePickedCategoryIds: ids } = settings.directory
  const picked = ids.filter((id) => settings.about.categories.some((category) => category.id === id)).length
  const none = on && source === "picked" && picked === 0
  return (
    <MenuViewRow
      id="category-cards"
      icon={<LayoutGridIcon />}
      label="Category cards"
      value={!on ? "Off" : none ? "None picked" : source === "picked" ? `${picked} ${plural(picked, "card")}` : "Top level"}
      empty={!on}
      missing={none}
      view={(leave) => <CategoryCardsView settings={settings} onLeave={leave} />}
    />
  )
}

function CategoryCardsView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const { save } = useSiteSettings()
  const { directory } = settings
  const [draft, setDraft] = React.useState(() => ({
    browseCategoriesEnabled: directory.browseCategoriesEnabled,
    browseCategorySource: directory.browseCategorySource,
    browsePickedCategoryIds: directory.browsePickedCategoryIds,
  }))
  // The server refuses a hand-picked row with nothing in it, so that waits for the first card.
  const waits = draft.browseCategoriesEnabled && draft.browseCategorySource === "picked" && !draft.browsePickedCategoryIds.length
  const { state } = useFormAutoSave({
    value: draft,
    ready: !waits,
    save: (typed) => save({ directory: typed }, () => saveBrowseCategories(typed)),
    describeError: getDirectorySettingsErrorMessage,
  })
  return (
    <SettingView
      title="Category cards"
      tip="A row of category cards at the top of the Directory page, each with its photo and how many listings are under it. They show only while nothing is searched or filtered."
      state={state}
      stopped="Pick a category first"
      onLeave={onLeave}
    >
      <TickField
        id="directory-category-cards"
        checked={draft.browseCategoriesEnabled}
        onChange={(browseCategoriesEnabled) => setDraft({ ...draft, browseCategoriesEnabled })}
      >
        Show category cards
      </TickField>
      {draft.browseCategoriesEnabled ? (
        <CategoryPicker
          idPrefix="directory-cards"
          categories={settings.about.categories}
          source={draft.browseCategorySource}
          pickedIds={draft.browsePickedCategoryIds}
          onSourceChange={(browseCategorySource) => setDraft({ ...draft, browseCategorySource })}
          onPickedChange={(browsePickedCategoryIds) => setDraft({ ...draft, browsePickedCategoryIds })}
        />
      ) : null}
    </SettingView>
  )
}

function MapRow({ settings }: Row) {
  const { save } = useSiteSettings()
  const on = settings.directory.mapEnabled
  const needsKey = on && !settings.keys.map
  return (
    <MenuViewRow
      id="map"
      icon={<MapIcon />}
      label="Map"
      value={needsKey ? "Needs a key" : on ? "On" : "Off"}
      empty={!on}
      missing={needsKey}
      view={(leave) => <MapView settings={settings} save={save} onLeave={leave} />}
    />
  )
}

function MapView({ settings, save, onLeave }: Row & { save: ReturnType<typeof useSiteSettings>["save"]; onLeave: () => void }) {
  const [on, setOn] = React.useState(settings.directory.mapEnabled)
  const { state } = useFormAutoSave({
    value: on,
    ready: true,
    save: (mapEnabled) => save({ directory: { mapEnabled } }, () => saveMapEnabled(mapEnabled)),
    describeError: getDirectorySettingsErrorMessage,
    delay: 0,
  })
  return (
    <SettingView title="Map" tip="A map button beside the results of the Directory page, with the same listings as pins." state={state} onLeave={onLeave}>
      <TickField id="directory-map" checked={on} onChange={setOn}>
        Offer a map on the Directory page
      </TickField>
      <GoogleKey which="map" />
      {settings.keys.map ? null : (
        <p className="text-sm text-muted-foreground">
          With no key there is no map button, even while the map is on. It is a second key, not the one for search by town: a key a
          browser uses has to be locked to your web address, and Google&apos;s place search refuses a key locked that way.
        </p>
      )}
    </SettingView>
  )
}

function TownSearchRow({ settings }: Row) {
  const key = settings.keys.town
  return (
    <MenuViewRow
      id="town-search"
      icon={<MapPinnedIcon />}
      label="Search by town"
      value={key ? "On" : "Needs a key"}
      missing={!key}
      view={(leave) => (
        <SettingView
          title="Search by town"
          tip="Lets a visitor find what is nearest a town or a postal code they type. The same key puts a pin on the map from a street address."
          state="saved"
          onLeave={leave}
        >
          <GoogleKey which="town" />
        </SettingView>
      )}
    />
  )
}

const NO_LABELS = "none"

function NeighbourhoodRow({ settings }: Row) {
  const { change } = useSiteSettings()
  const { categories } = settings.about
  const now = settings.directory.neighbourhoodCategoryId
  const nameOf = (id: string) => categories.find((category) => category.id === id)?.name ?? ""
  // Only a category with others under it can name neighbourhoods.
  const parents = categories.filter((category) => categories.some((child) => child.parentId === category.id))
  return (
    <MenuChoiceRow
      id="neighbourhoods"
      icon={<MapPinIcon />}
      label="Neighbourhoods"
      tip="The category whose own categories are a listing's neighbourhood, as the label on its card. Every other category it is in is left off the card."
      value={now ? nameOf(now) : "No labels"}
      empty={!now}
      options={[{ value: NO_LABELS, label: "No labels" }, ...parents.map((category) => ({ value: category.id, label: category.name }))]}
      selected={now || NO_LABELS}
      searchLabel="Find a category"
      noMatch="No category by that name has others under it."
      ask={(picked) =>
        picked === NO_LABELS
          ? {
              title: "Take the neighbourhood labels off?",
              description: "Every listing's card loses its neighbourhood, and Real estate, City tracker and the plans have no neighbourhoods to pick from.",
              confirmLabel: "Take them off",
            }
          : {
              title: `Take neighbourhoods from ${nameOf(picked)}?`,
              description: `Every listing's card, and the neighbourhoods in Real estate, City tracker and the plans, then come from the categories under ${nameOf(picked)}.`,
              confirmLabel: "Use it",
            }
      }
      onPick={(picked) => {
        const neighbourhoodCategoryId = picked === NO_LABELS ? "" : picked
        void change({ directory: { neighbourhoodCategoryId } }, () => saveNeighbourhoodCategory(neighbourhoodCategoryId))
      }}
    />
  )
}

function ListingSwitches({ settings }: Row) {
  const { change } = useSiteSettings()
  return (
    <>
      <MenuSwitchRow
        id="messages"
        icon={<MessageCircleIcon />}
        label="Messages"
        tip="Adds “Message the owner” to every listing with an approved claim. The message is emailed to the owner, who replies straight to the visitor. The owner's address is never shown, and the visitor's name, address and words are kept for 30 days."
        on={settings.directory.ownerMessagesEnabled}
        onChange={(ownerMessagesEnabled) => void change({ directory: { ownerMessagesEnabled } }, () => saveOwnerMessagesEnabled(ownerMessagesEnabled))}
      />
      <MenuSwitchRow
        id="badges"
        icon={<BadgeCheckIcon />}
        label="Badges"
        tip="Lets a listing's owner copy a badge for their own website. It links to their listing here."
        on={settings.directory.badgesEnabled}
        onChange={(badgesEnabled) => void change({ directory: { badgesEnabled } }, () => saveBadgeSettings(badgesEnabled))}
      />
    </>
  )
}

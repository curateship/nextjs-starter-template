import * as React from "react"

import { CategoryPicker } from "@/components/directory/category-picker"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { FindPerson } from "@/components/directory-people/picked-people"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { FindPost, PostOrderList } from "@/components/posts/post-order-list"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { loadTrackerKinds } from "@/lib/api/city-tracker/kinds"
import { TRACKER_GROUP_LABELS, TRACKER_PUBLIC_SORT_LABELS } from "@/lib/city-tracker/city-tracker-page"
import { TRACKER_STATUSES } from "@/lib/city-tracker/tracker-fields"
import { loadCategories, type Category } from "@/lib/api/directory/categories"
import { loadPickedPerson, type PickedPerson } from "@/lib/api/directory-people/listing-people"
import { loadPeopleRoles } from "@/lib/api/directory-people/roles"
import { findPublishedPosts, loadPostRowChoices, type PostChoice } from "@/lib/api/posts/setup"
import { loadRealEstateKinds } from "@/lib/api/real-estate/kinds"
import { loadRealEstateNeighbourhoods } from "@/lib/api/real-estate/real-estate"
import type { AppFrontPageRowEditorProps } from "@/lib/app-options"
import {
  cleanCategoriesRowSettings,
  cleanDealsRowSettings,
  cleanFestivalsRowSettings,
  cleanListingsRowSettings,
  cleanPeopleRowSettings,
  cleanPickedRowSettings,
  cleanPostsRowSettings,
  cleanPropertiesRowSettings,
  cleanRolesRowSettings,
  cleanSpotlightRowSettings,
  canOrderBySoonest,
  cleanTrackerKindsRowSettings,
  cleanTrackerRowSettings,
  TRACKER_ROW_ORDERS,
  PEOPLE_ROW_ORDER_LABELS,
  PEOPLE_ROW_ORDERS,
  POSTS_ROW_SHOW_LABELS,
  POSTS_ROW_SHOWS,
} from "@/lib/directory/front-page-kinds"
import {
  DIRECTORY_FRONT_PAGE_COUNT_MAX,
  DIRECTORY_FRONT_PAGE_COUNT_MIN,
  DIRECTORY_FRONT_PAGE_LAYOUT_LABELS,
  DIRECTORY_FRONT_PAGE_LAYOUTS,
  DIRECTORY_FRONT_PAGE_SORT_HINTS,
  DIRECTORY_FRONT_PAGE_SORT_LABELS,
  DIRECTORY_FRONT_PAGE_SORTS,
} from "@/lib/directory/front-page"
import {
  PUBLIC_GRID_COLUMNS_AUTO,
  PUBLIC_GRID_COLUMNS_MAX,
} from "@/lib/layout/grid-columns"
import { POST_LOOK_LABELS, POST_LOOKS, readPostLook } from "@/lib/posts/post-settings"
import { DEAL_LABELS, DEALS } from "@/lib/real-estate/real-estate-fields"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The fields behind each of CMS's own front page rows, inside the shell's row
 * window.
 *
 * One file for all of them, because they share the category picker, the "how many"
 * box and the loading of this site's categories. The shell hands each panel the
 * row's saved fields and takes back a whole new set, so nothing here knows how
 * the row is stored.
 *
 * Every panel cleans what it is given on the way in and writes a complete set
 * on the way out, so a row hand-edited in the settings row, or saved before a
 * field existed, still opens with something sensible in every box.
 */

/** Every category is the empty filter, and a select cannot hold an empty value. */
const EVERY = "all"

/** "The grid decides" is stored as 0, and a select cannot hold a number. */
const AUTO_COLUMNS = "auto"

/**
 * This site's categories, loaded once per window rather than once per panel.
 * Switching a row from listings to events must not fetch them again.
 */
function useSiteCategories() {
  const [categories, setCategories] = React.useState<Category[]>([])

  React.useEffect(() => {
    let alive = true
    void loadCategories()
      .then((loaded) => {
        if (alive) setCategories(loaded)
      })
      .catch(() => showErrorToast("The categories could not be loaded."))
    return () => {
      alive = false
    }
  }, [])

  return categories
}

/** The typed count, or null unless it is a whole number the row allows. */
function countFrom(text: string): number | null {
  const count = Number(text)
  return text.trim() !== "" &&
    Number.isInteger(count) &&
    count >= DIRECTORY_FRONT_PAGE_COUNT_MIN &&
    count <= DIRECTORY_FRONT_PAGE_COUNT_MAX
    ? count
    : null
}

function CountField({
  id,
  value,
  disabled,
  hint,
  onChange,
}: {
  id: string
  value: number
  disabled: boolean
  hint: string
  onChange: (count: number) => void
}) {
  // What is typed, held here so the box can be emptied and retyped. Read as a
  // number straight away, an empty box was 0, the row's rules turned that
  // into 1, and typing 8 next gave 18. Only a whole number in range is saved.
  const [text, setText] = React.useState(String(value))
  const [shown, setShown] = React.useState(value)
  if (value !== shown) {
    setShown(value)
    setText(String(value))
  }
  const fits = countFrom(text) !== null
  const problem = fits
    ? null
    : `From ${DIRECTORY_FRONT_PAGE_COUNT_MIN} to ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`

  return (
    <div className="relative grid max-w-40 gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        How many
      </FieldLabel>
      <Input
        id={id}
        type="number"
        min={DIRECTORY_FRONT_PAGE_COUNT_MIN}
        max={DIRECTORY_FRONT_PAGE_COUNT_MAX}
        value={text}
        disabled={disabled}
        aria-invalid={!fits}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => {
          setText(event.target.value)
          const count = countFrom(event.target.value)
          if (count !== null) onChange(count)
        }}
      />
      <FieldProblem id={id} problem={problem} />
    </div>
  )
}

/**
 * How many cards the row puts on one line. Offered on every row that draws a
 * grid of cards, because a row of three posts and a row of three listings
 * under it should be able to line up.
 */
function ColumnsField({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string
  value: number
  disabled: boolean
  onChange: (columns: number) => void
}) {
  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor={id}
        hint="At most this many on one line. A phone always draws one card per line, whatever this says."
      >
        Columns
      </FieldLabel>
      <Select
        value={
          value === PUBLIC_GRID_COLUMNS_AUTO ? AUTO_COLUMNS : String(value)
        }
        disabled={disabled}
        onValueChange={(next) =>
          onChange(
            next === AUTO_COLUMNS ? PUBLIC_GRID_COLUMNS_AUTO : Number(next)
          )
        }
      >
        <SelectTrigger id={id} className="w-full sm:w-fit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO_COLUMNS}>Fit the screen</SelectItem>
          {Array.from({ length: PUBLIC_GRID_COLUMNS_MAX }, (_, index) => (
            <SelectItem key={index + 1} value={String(index + 1)}>
              {index + 1}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function CategoryField({
  id,
  value,
  categories,
  disabled,
  hint,
  everyLabel,
  onChange,
}: {
  id: string
  value: string | null
  categories: Category[]
  disabled: boolean
  hint: string
  everyLabel: string
  onChange: (categoryId: string | null) => void
}) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        Category
      </FieldLabel>
      <Select
        value={value ?? EVERY}
        disabled={disabled}
        onValueChange={(next) => onChange(next === EVERY ? null : next)}
      >
        <SelectTrigger id={id} className="w-full sm:w-fit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EVERY}>{everyLabel}</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function ListingsRowPanel({
  settings,
  disabled,
  onChange,
}: AppFrontPageRowEditorProps) {
  const categories = useSiteCategories()
  const row = cleanListingsRowSettings(settings)

  return (
    <>
      <CategoryField
        id="front-page-row-listings-category"
        value={row.categoryId}
        categories={categories}
        disabled={disabled}
        hint="A row whose category has nothing published in it is left off the page entirely."
        everyLabel="Every category"
        onChange={(categoryId) => onChange({ ...row, categoryId })}
      />

      <div className="grid gap-2">
        <FieldLabel
          htmlFor="front-page-row-listings-sort"
          hint={DIRECTORY_FRONT_PAGE_SORT_HINTS[row.sort]}
        >
          Order
        </FieldLabel>
        <Select
          value={row.sort}
          disabled={disabled}
          onValueChange={(sort) =>
            onChange({ ...row, sort: sort as typeof row.sort })
          }
        >
          <SelectTrigger
            id="front-page-row-listings-sort"
            className="w-full sm:w-fit"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DIRECTORY_FRONT_PAGE_SORTS.map((value) => (
              <SelectItem key={value} value={value}>
                {DIRECTORY_FRONT_PAGE_SORT_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <CountField
        id="front-page-row-listings-count"
        value={row.count}
        disabled={disabled}
        hint={`Between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />

      <div className="grid gap-2">
        <FieldLabel
          htmlFor="front-page-row-listings-layout"
          hint="A map only plots listings that have a location, and it needs this site's map key. Without one the row draws as a grid."
        >
          Arrangement
        </FieldLabel>
        <Select
          value={row.layout}
          disabled={disabled}
          onValueChange={(layout) =>
            onChange({ ...row, layout: layout as typeof row.layout })
          }
        >
          <SelectTrigger
            id="front-page-row-listings-layout"
            className="w-full sm:w-fit"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DIRECTORY_FRONT_PAGE_LAYOUTS.map((value) => (
              <SelectItem key={value} value={value}>
                {DIRECTORY_FRONT_PAGE_LAYOUT_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* One card per line and a map have no columns, so the box is left out
          rather than sitting there greyed. The saved number is kept either
          way, so switching back to a grid brings it back. */}
      {row.layout === "grid" ? (
        <ColumnsField
          id="front-page-row-listings-columns"
          value={row.columns}
          disabled={disabled}
          onChange={(columns) => onChange({ ...row, columns })}
        />
      ) : null}
    </>
  )
}

export function CategoriesRowPanel({
  settings,
  disabled,
  onChange,
}: AppFrontPageRowEditorProps) {
  const categories = useSiteCategories()
  const row = cleanCategoriesRowSettings(settings)

  return (
    <>
      <CategoryPicker
        idPrefix="front-page-row-categories"
        categories={categories}
        source={row.source}
        pickedIds={row.pickedCategoryIds}
        disabled={disabled}
        onSourceChange={(source) => onChange({ ...row, source })}
        onPickedChange={(pickedCategoryIds) =>
          onChange({ ...row, pickedCategoryIds })
        }
      />
      <CountField
        id="front-page-row-categories-count"
        value={row.count}
        disabled={disabled}
        hint={`At most this many cards, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
    </>
  )
}

/**
 * Events and deals are the same panel with different words: a category or
 * every one of them, and how many.
 */
function PickedRowPanel({
  settings,
  disabled,
  onChange,
  idPrefix,
  categoryHint,
  everyLabel,
  plural,
}: AppFrontPageRowEditorProps & {
  idPrefix: string
  categoryHint: string
  everyLabel: string
  plural: string
}) {
  const categories = useSiteCategories()
  const row = cleanPickedRowSettings(settings)

  return (
    <>
      <CategoryField
        id={`${idPrefix}-category`}
        value={row.categoryId}
        categories={categories}
        disabled={disabled}
        hint={categoryHint}
        everyLabel={everyLabel}
        onChange={(categoryId) => onChange({ ...row, categoryId })}
      />
      <CountField
        id={`${idPrefix}-count`}
        value={row.count}
        disabled={disabled}
        hint={`At most this many ${plural}, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
      <ColumnsField
        id={`${idPrefix}-columns`}
        value={row.columns}
        disabled={disabled}
        onChange={(columns) => onChange({ ...row, columns })}
      />
    </>
  )
}

export function EventsRowPanel(props: AppFrontPageRowEditorProps) {
  return (
    <PickedRowPanel
      {...props}
      idPrefix="front-page-row-events"
      categoryHint="Only events filed under this category, not its subcategories."
      everyLabel="Every event"
      plural="events"
    />
  )
}

/**
 * Deals add one box to the category, count and columns: Members only, which
 * fills the row with deals kept for the site's paying members (directory
 * task 50). Always drawn, because a row is set up before its deals exist.
 */
export function DealsRowPanel(props: AppFrontPageRowEditorProps) {
  const row = cleanDealsRowSettings(props.settings)
  return (
    <>
      <PickedRowPanel
        {...props}
        // The shared fields write their own three; the tick rides along.
        onChange={(next) => props.onChange({ ...next, membersOnly: row.membersOnly })}
        idPrefix="front-page-row-deals"
        categoryHint="Only deals at listings filed under this category, not its subcategories."
        everyLabel="Every deal"
        plural="deals"
      />
      <div className="grid gap-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id="front-page-row-deals-members-only"
            checked={row.membersOnly}
            disabled={props.disabled}
            onCheckedChange={(checked) =>
              props.onChange({ ...row, membersOnly: checked === true })
            }
          />
          <FieldLabel htmlFor="front-page-row-deals-members-only">
            Members only
          </FieldLabel>
        </div>
        <p className="text-sm text-muted-foreground">
          Only deals kept for paying members. The row hides itself while there are none.
        </p>
      </div>
    </>
  )
}

/**
 * A row of posts (task posts/01, Parts 52, 53 and 56 to 58): the newest, the
 * most read this week, ones picked by hand, or one series. Then how they look.
 */
export function PostsRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const categories = useSiteCategories()
  const row = cleanPostsRowSettings(settings)
  const { posts, series, keep } = usePostRowChoices(row.postIds)
  const byRule = row.show === "newest" || row.show === "most-read"

  return (
    <>
      <PickField
        id="front-page-row-posts-show"
        label="Show"
        value={row.show}
        options={POSTS_ROW_SHOWS.map((show) => ({ id: show, name: POSTS_ROW_SHOW_LABELS[show] }))}
        disabled={disabled}
        onChange={(show) => onChange(cleanPostsRowSettings({ ...row, show }))}
      />
      {byRule ? (
        <CategoryField
          id="front-page-row-posts-category"
          value={row.categoryId}
          categories={categories}
          disabled={disabled}
          hint="Only posts filed under this category, not its subcategories."
          everyLabel="Every post"
          onChange={(categoryId) => onChange({ ...row, categoryId })}
        />
      ) : null}
      {row.show === "picked" ? (
        <PickedPosts
          posts={posts}
          disabled={disabled}
          onChange={(next) => {
            keep(next)
            onChange({ ...row, postIds: next.map((post) => post.id) })
          }}
        />
      ) : null}
      {row.show === "series" ? (
        series.length ? (
          <PickField
            id="front-page-row-posts-series"
            label="Series"
            value={row.seriesId}
            options={series.map(({ id, title }) => ({ id, name: title }))}
            everyLabel="Pick a series"
            disabled={disabled}
            onChange={(seriesId) => onChange({ ...row, seriesId })}
          />
        ) : (
          <p className="text-sm text-muted-foreground">There are no series yet. Make one in Posts, on the Series row.</p>
        )
      ) : null}
      {row.show === "picked" ? null : (
        <CountField
          id="front-page-row-posts-count"
          value={row.count}
          disabled={disabled}
          hint={`At most this many posts, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
          onChange={(count) => onChange({ ...row, count })}
        />
      )}
      <PickField
        id="front-page-row-posts-look"
        label="How they look"
        value={row.look}
        options={POST_LOOKS.map((look) => ({ id: look, name: POST_LOOK_LABELS[look] }))}
        disabled={disabled}
        onChange={(look) => onChange({ ...row, look: readPostLook(look) })}
      />
      {row.look === "photo" ? (
        <ColumnsField
          id="front-page-row-posts-columns"
          value={row.columns}
          disabled={disabled}
          onChange={(columns) => onChange({ ...row, columns })}
        />
      ) : null}
      <div className="flex items-center gap-2">
        <Checkbox
          id="front-page-row-posts-lead"
          checked={row.lead}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...row, lead: checked === true })}
        />
        <FieldLabel htmlFor="front-page-row-posts-lead">Make the first post large</FieldLabel>
      </div>
    </>
  )
}

/** The titles behind the picked posts, and the site's series, read once per window. */
function usePostRowChoices(postIds: string[]) {
  const [first] = React.useState(postIds)
  const [posts, setPosts] = React.useState<PostChoice[]>([])
  const [series, setSeries] = React.useState<{ id: string; title: string }[]>([])

  React.useEffect(() => {
    let alive = true
    void loadPostRowChoices(first)
      .then((loaded) => {
        if (!alive) return
        setSeries(loaded.series)
        // Anything picked before the titles arrived stays.
        setPosts((now) => (now.length ? now : loaded.posts))
      })
      .catch(() => showErrorToast("The posts could not be loaded."))
    return () => {
      alive = false
    }
  }, [first])

  // The row's own order is the one that counts: a dropped change puts the list back.
  return { posts: postIds.flatMap((id) => posts.find((post) => post.id === id) ?? []), series, keep: setPosts }
}

function PickedPosts({
  posts,
  disabled,
  onChange,
}: {
  posts: PostChoice[]
  disabled: boolean
  onChange: (posts: PostChoice[]) => void
}) {
  const [open, setOpen] = React.useState(false)
  const full = posts.length >= DIRECTORY_FRONT_PAGE_COUNT_MAX
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">Posts</p>
      {posts.length ? (
        <PostOrderList
          id="front-page-row-posts"
          posts={posts}
          busy={disabled}
          onOrder={onChange}
          onRemove={(post) => onChange(posts.filter((each) => each.id !== post.id))}
          removeLabel={(post) => `Take ${post.title} off the row`}
        />
      ) : null}
      {full ? (
        <p className="text-sm text-muted-foreground">That is {DIRECTORY_FRONT_PAGE_COUNT_MAX}, the most a row holds.</p>
      ) : (
        <FindPost
          id="front-page-row-posts-search"
          open={open}
          onOpenChange={setOpen}
          busy={disabled}
          picked={posts.map((post) => post.id)}
          find={findPublishedPosts}
          onPick={(post) => onChange([...posts, post])}
          note={(_post, picked) => (picked ? "Already on the row" : "Published")}
          nothing="Nothing is published yet."
        />
      )}
    </div>
  )
}

/** One choice from a short list, with a named "every one of them" first. */
function PickField({
  id,
  label,
  hint,
  value,
  options,
  everyLabel,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value: string | null
  options: readonly { id: string; name: string }[]
  /** Left out, one has to be picked. */
  everyLabel?: string
  disabled: boolean
  onChange: (value: string | null) => void
}) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Select
        value={value ?? EVERY}
        disabled={disabled}
        onValueChange={(next) => onChange(next === EVERY ? null : next)}
      >
        <SelectTrigger id={id} className="w-full sm:w-fit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {everyLabel ? <SelectItem value={EVERY}>{everyLabel}</SelectItem> : null}
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** This site's property kinds and neighbourhoods, loaded once per window. */
function usePropertyChoices() {
  const [choices, setChoices] = React.useState<{
    kinds: { id: string; name: string }[]
    neighbourhoods: { id: string; name: string }[]
  }>({ kinds: [], neighbourhoods: [] })

  React.useEffect(() => {
    let alive = true
    void Promise.all([loadRealEstateKinds(), loadRealEstateNeighbourhoods()])
      .then(([kinds, neighbourhoods]) => {
        if (alive) setChoices({ kinds, neighbourhoods })
      })
      .catch(() => showErrorToast("The kinds and neighbourhoods could not be loaded."))
    return () => {
      alive = false
    }
  }, [])

  return choices
}

/**
 * The newest properties (task real-estate/01, Part 21): for sale or for
 * rent, one kind or every kind, one neighbourhood or every one, how many,
 * and how many on a line. A site with no kinds or no neighbourhoods has no
 * box for them.
 */
export function PropertiesRowPanel({
  settings,
  disabled,
  onChange,
}: AppFrontPageRowEditorProps) {
  const { kinds, neighbourhoods } = usePropertyChoices()
  const row = cleanPropertiesRowSettings(settings)

  return (
    <>
      <PickField
        id="front-page-row-properties-deal"
        label="For sale or for rent"
        value={row.deal}
        options={DEALS.map((deal) => ({ id: deal, name: DEAL_LABELS[deal] }))}
        disabled={disabled}
        onChange={(deal) => onChange({ ...row, deal: deal === "rent" ? "rent" : "sale" })}
      />
      {kinds.length ? (
        <PickField
          id="front-page-row-properties-kind"
          label="Kind"
          value={row.kindId}
          options={kinds}
          everyLabel="Every kind"
          disabled={disabled}
          onChange={(kindId) => onChange({ ...row, kindId })}
        />
      ) : null}
      {neighbourhoods.length ? (
        <PickField
          id="front-page-row-properties-neighbourhood"
          label="Neighbourhood"
          value={row.neighbourhoodId}
          options={neighbourhoods}
          everyLabel="Every neighbourhood"
          disabled={disabled}
          onChange={(neighbourhoodId) => onChange({ ...row, neighbourhoodId })}
        />
      ) : null}
      <CountField
        id="front-page-row-properties-count"
        value={row.count}
        disabled={disabled}
        hint={`At most this many properties, newest first, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
      <ColumnsField
        id="front-page-row-properties-columns"
        value={row.columns}
        disabled={disabled}
        onChange={(columns) => onChange({ ...row, columns })}
      />
    </>
  )
}

/** The festivals on now and coming up: how many, and how many on a line. */
export function FestivalsRowPanel({
  settings,
  disabled,
  onChange,
}: AppFrontPageRowEditorProps) {
  const row = cleanFestivalsRowSettings(settings)

  return (
    <>
      <CountField
        id="front-page-row-festivals-count"
        value={row.count}
        disabled={disabled}
        hint={`At most this many festivals, the ones on now first, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
      <ColumnsField
        id="front-page-row-festivals-columns"
        value={row.columns}
        disabled={disabled}
        onChange={(columns) => onChange({ ...row, columns })}
      />
    </>
  )
}

/** The site's roles for the People row's box, loaded once per window. */
function usePeopleRoles() {
  const [roles, setRoles] = React.useState<{ id: string; name: string }[]>([])

  React.useEffect(() => {
    let alive = true
    void loadPeopleRoles()
      .then((loaded) => {
        if (alive) setRoles(loaded.map(({ id, pluralName }) => ({ id, name: pluralName })))
      })
      .catch(() => showErrorToast("The roles could not be loaded."))
    return () => {
      alive = false
    }
  }, [])

  return roles
}

/** A row of people (task people/01, Part 46): one role or every role, an order, how many, and how many on a line. */
export function PeopleRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const roles = usePeopleRoles()
  const row = cleanPeopleRowSettings(settings)

  return (
    <>
      <PickField
        id="front-page-row-people-role"
        label="Role"
        hint="A row whose role has nobody published in it is left off the page."
        value={row.roleId}
        options={roles}
        everyLabel="Every role"
        disabled={disabled}
        onChange={(roleId) => onChange({ ...row, roleId })}
      />
      <PickField
        id="front-page-row-people-order"
        label="Order"
        value={row.order}
        options={PEOPLE_ROW_ORDERS.map((order) => ({ id: order, name: PEOPLE_ROW_ORDER_LABELS[order] }))}
        disabled={disabled}
        onChange={(order) => onChange(cleanPeopleRowSettings({ ...row, order }))}
      />
      <CountField
        id="front-page-row-people-count"
        value={row.count}
        disabled={disabled}
        hint={`At most this many people, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
      <ColumnsField
        id="front-page-row-people-columns"
        value={row.columns}
        disabled={disabled}
        onChange={(columns) => onChange({ ...row, columns })}
      />
    </>
  )
}

/** Who the picked person is, read once per window. "gone" was deleted since. */
function usePickedPerson(personId: string | null) {
  const [first] = React.useState(personId)
  const [person, setPerson] = React.useState<PickedPerson | "gone" | null>(null)

  React.useEffect(() => {
    if (!first) return
    let alive = true
    void loadPickedPerson(first)
      .then((loaded) => {
        // Anybody picked before the answer arrived stays.
        if (alive) setPerson((now) => now ?? loaded ?? "gone")
      })
      .catch(() => showErrorToast("The person could not be loaded."))
    return () => {
      alive = false
    }
  }, [first])

  return [person, setPerson] as const
}

/** The Spotlight row (Part 47): somebody picked, or nobody, and then it changes by itself every Monday. */
export function SpotlightRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const row = cleanSpotlightRowSettings(settings)
  const [person, setPerson] = usePickedPerson(row.personId)
  const [finding, setFinding] = React.useState(false)

  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor="front-page-row-spotlight-person"
        hint="With nobody picked it changes every Monday, among people with a photo and a write-up."
      >
        Person
      </FieldLabel>
      {row.personId === null ? (
        <p className="text-sm text-muted-foreground">Nobody is picked, so it changes every Monday.</p>
      ) : person && person !== "gone" ? (
        <div className="flex items-center gap-3">
          <PersonPhoto person={person} color={person.color ?? undefined} sizes="32px" className="size-8 rounded-full text-xs" />
          <div className="grid min-w-0">
            <p className="truncate text-sm font-medium">{person.name}</p>
            {person.status === "published" ? null : (
              <p className="text-xs text-amber-700 dark:text-amber-300">Not on the lists, so the row changes every Monday</p>
            )}
          </div>
        </div>
      ) : person === "gone" ? (
        <p className="text-sm text-amber-700 dark:text-amber-300">They were deleted, so the row changes every Monday.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <FindPerson
          id="front-page-row-spotlight-person"
          add={row.personId ? "Pick somebody else" : "Pick a person"}
          open={finding}
          onOpenChange={setFinding}
          busy={disabled}
          picked={row.personId ? [row.personId] : []}
          publishedOnly
          onPick={(picked) => {
            setPerson(picked)
            onChange({ personId: picked.id })
          }}
        />
        {row.personId ? (
          <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange({ personId: null })}>
            Change every Monday
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** Role cards (Part 48): every role with somebody in it, so only how many on a line. */
export function RolesRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const row = cleanRolesRowSettings(settings)

  return (
    <ColumnsField
      id="front-page-row-roles-columns"
      value={row.columns}
      disabled={disabled}
      onChange={(columns) => onChange({ ...row, columns })}
    />
  )
}

/** The site's City tracker kinds for the row's box, loaded once per window. */
function useTrackerKinds() {
  const [kinds, setKinds] = React.useState<{ id: string; name: string }[]>([])

  React.useEffect(() => {
    let alive = true
    void loadTrackerKinds()
      .then((loaded) => {
        if (alive) setKinds(loaded.map(({ id, pluralName }) => ({ id, name: pluralName })))
      })
      .catch(() => showErrorToast("The kinds could not be loaded."))
    return () => {
      alive = false
    }
  }, [])

  return kinds
}

/** A row of City tracker places (task city-tracker/01, Part 51). */
export function TrackerRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const kinds = useTrackerKinds()
  const row = cleanTrackerRowSettings(settings)
  const orders = TRACKER_ROW_ORDERS.filter((order) => order === "latest" || canOrderBySoonest(row.status))

  return (
    <>
      <PickField
        id="front-page-row-tracker-status"
        label="Status"
        value={row.status}
        options={TRACKER_STATUSES.map((status) => ({ id: status, name: TRACKER_GROUP_LABELS[status] }))}
        everyLabel="Every status"
        disabled={disabled}
        onChange={(status) => onChange(cleanTrackerRowSettings({ ...row, status }))}
      />
      <PickField
        id="front-page-row-tracker-kind"
        label="Kind"
        value={row.kindId}
        options={kinds}
        everyLabel="Every kind"
        disabled={disabled}
        onChange={(kindId) => onChange({ ...row, kindId })}
      />
      <PickField
        id="front-page-row-tracker-order"
        label="Order"
        value={row.order}
        options={orders.map((order) => ({ id: order, name: TRACKER_PUBLIC_SORT_LABELS[order] }))}
        disabled={disabled}
        onChange={(order) => onChange(cleanTrackerRowSettings({ ...row, order }))}
      />
      <CountField
        id="front-page-row-tracker-count"
        value={row.count}
        disabled={disabled}
        hint={`At most this many places, between ${DIRECTORY_FRONT_PAGE_COUNT_MIN} and ${DIRECTORY_FRONT_PAGE_COUNT_MAX}.`}
        onChange={(count) => onChange({ ...row, count })}
      />
      <ColumnsField
        id="front-page-row-tracker-columns"
        value={row.columns}
        disabled={disabled}
        onChange={(columns) => onChange({ ...row, columns })}
      />
    </>
  )
}

/** Kind cards (Part 52): every kind with something on the page, so only how many on a line. */
export function TrackerKindsRowPanel({ settings, disabled, onChange }: AppFrontPageRowEditorProps) {
  const row = cleanTrackerKindsRowSettings(settings)

  return (
    <ColumnsField
      id="front-page-row-tracker-kinds-columns"
      value={row.columns}
      disabled={disabled}
      onChange={(columns) => onChange({ ...row, columns })}
    />
  )
}

/** The numbers row (Part 53) counts for itself, so there is nothing to pick. */
export function TrackerNumbersRowPanel() {
  return <p className="text-sm text-muted-foreground">This row counts for itself, so there is nothing to set.</p>
}

/** The sign-up row has nothing to pick: its heading and line are the row's own. */
export function NewsletterRowPanel() {
  return (
    <p className="text-sm text-muted-foreground">
      The heading and the line are the ones above. With no line, the box says what the newsletter holds.
    </p>
  )
}

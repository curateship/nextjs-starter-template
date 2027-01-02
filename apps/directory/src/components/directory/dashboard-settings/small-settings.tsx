import * as React from "react"
import {
  BadgeCheckIcon,
  Building2Icon,
  CalendarIcon,
  CircleDollarSignIcon,
  HardHatIcon,
  LayoutGridIcon,
  LightbulbIcon,
  MessageCircleIcon,
  ReceiptIcon,
  TextIcon,
  UserPlusIcon,
  UsersIcon,
  PercentIcon,
  HouseIcon,
} from "lucide-react"

import { CheckedBox, PageRow, PageWordsRow, SignUpBoxRow, TimeZoneRow, TypedRow, WrappingBox } from "@/components/directory/dashboard-settings/shared-rows"
import { SettingRows, SettingToggles, useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { MenuBand, MenuChoiceRow, MenuSwitchRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { LimitedField, SettingView, TickField } from "@/components/shared/notes/setting-view"
import { saveTrackerSettingsPart } from "@/lib/api/city-tracker/settings"
import { savePeopleSettingsPart } from "@/lib/api/directory-people/settings"
import { saveJobPayRequired } from "@/lib/api/directory/settings"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { describeAuthError } from "@/lib/api/error-message"
import { saveRealEstateSettingsPart } from "@/lib/api/real-estate/settings"
import { TRACKER_STATUS_PAGES } from "@/lib/city-tracker/city-tracker-page"
import { readTrackerCardStyle, TRACKER_CARD_STYLE_LABELS, TRACKER_CARD_STYLES, TRACKER_STATUSES } from "@/lib/city-tracker/tracker-fields"
import { TRACKER_CITY_MAX, TRACKER_INTRO_MAX, TRACKER_SETTING_DEFAULTS } from "@/lib/city-tracker/tracker-settings"
import type { PeopleSettings } from "@/lib/directory-people/people-settings"
import { PERSON_CARD_STYLE_LABELS, PERSON_CARD_STYLES, readPersonCardStyle } from "@/lib/directory-people/person-fields"
import { currencySign } from "@/lib/directory/named-money"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { REAL_ESTATE_DAYS } from "@/lib/real-estate/real-estate-fields"
import { FREE_PROPERTIES_MAX, type RealEstateSettings } from "@/lib/real-estate/real-estate-settings"
import { priceBox, rateBox, readCurrency, readFree, readPrice, readRate } from "@/lib/real-estate/typed-fees"

/** The rows of the Events, Jobs, Real estate, People and City tracker ⋮ menus (task polish/41, Ask 2). */

type Row = { settings: SiteSettings }

const refused = (name: string) => (error: unknown) =>
  describeAuthError(error instanceof Error ? error.message : "") ?? `The ${name} settings could not be saved. Please try again.`

// Events

export const EventsSettings = () => <SettingRows>{() => <TimeZoneRow />}</SettingRows>

export function EventsToggles() {
  return (
    <SettingToggles>
      {() => (
        <MenuBand storageId="events-page" icon={<CalendarIcon />} title="Events page">
          <PageRow path="/events" name="Events" />
          <PageWordsRow
            page="events"
            tip="The title is also the page's name on Google and in the browser's tab. The line that names the time zone always stays."
          />
          <PageWordsRow id="festivals-title" page="festivals" label="Festivals title and intro" />
          <SignUpBoxRow place="events" />
        </MenuBand>
      )}
    </SettingToggles>
  )
}

// Jobs

export function JobsSettings() {
  const { change } = useSiteSettings()
  return (
    <SettingRows>
      {({ directory }) => (
        <MenuSwitchRow
          id="pay-shown"
          icon={<CircleDollarSignIcon />}
          label="Pay shown"
          tip="With this on, a job without its pay can't be sent or published. Ontario requires pay on job ads from employers with 25 or more people. Jobs already open stay open."
          on={directory.jobPayRequired}
          onChange={(jobPayRequired) => void change({ directory: { jobPayRequired } }, () => saveJobPayRequired(jobPayRequired))}
        />
      )}
    </SettingRows>
  )
}

export function JobsToggles() {
  return (
    <SettingToggles>
      {() => (
        <MenuBand storageId="jobs-page" icon={<Building2Icon />} title="Jobs page">
          <PageRow path="/jobs" name="Jobs" />
          <PageWordsRow page="jobs" />
          <SignUpBoxRow place="jobs" />
        </MenuBand>
      )}
    </SettingToggles>
  )
}

// Real estate

export const RealEstateSettingRows = () => <SettingRows>{() => <TimeZoneRow />}</SettingRows>

export function RealEstateToggles() {
  return (
    <SettingToggles>
      {(settings) => (
        <>
          <MenuBand storageId="real-estate-page" icon={<HouseIcon />} title="Real estate page">
            <PageRow path="/real-estate" name="Real estate" />
            <PageWordsRow page="real-estate" />
            <SignUpBoxRow place="real-estate" />
          </MenuBand>
          <MenuBand storageId="real-estate-from-owners" icon={<UserPlusIcon />} title="Properties from owners">
            <WhoCanAddRow settings={settings} />
            <FeesRow settings={settings} />
            <RateRow settings={settings} />
          </MenuBand>
        </>
      )}
    </SettingToggles>
  )
}

const realEstateRefused = refused("Real estate")

function WhoCanAddRow({ settings }: Row) {
  const { types } = settings.about
  const ticked = types.filter((type) => settings.realEstate.posterTypeIds.includes(type.id))
  return (
    <MenuViewRow
      id="who-can-add"
      icon={<UsersIcon />}
      label="Who can add"
      value={ticked.length === 0 ? "Only you" : ticked.length === 1 ? ticked[0]!.name : `${ticked.length} ${plural(ticked.length, "type")}`}
      empty={!ticked.length}
      view={(leave) => <WhoCanAddView settings={settings} onLeave={leave} />}
    />
  )
}

function WhoCanAddView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const { save } = useSiteSettings()
  const [posterTypeIds, setIds] = React.useState(settings.realEstate.posterTypeIds)
  const { state } = useFormAutoSave({
    value: posterTypeIds,
    ready: true,
    save: (ids) => save({ realEstate: { posterTypeIds: ids } }, () => saveRealEstateSettingsPart({ posterTypeIds: ids })),
    describeError: realEstateRefused,
  })
  return (
    <SettingView
      title="Who can add properties"
      tip="An owner whose listing has one of these types gets Properties in their business dashboard. Tick none and only you add properties. Unticking a type leaves its properties up until they end."
      state={state}
      onLeave={onLeave}
    >
      {settings.about.types.length ? (
        settings.about.types.map((type) => (
          <TickField
            key={type.id}
            id={`real-estate-type-${type.id}`}
            checked={posterTypeIds.includes(type.id)}
            onChange={(on) => setIds(on ? [...posterTypeIds, type.id] : posterTypeIds.filter((id) => id !== type.id))}
          >
            {type.name}
          </TickField>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">
          This site has no listing types yet. Add one in Listings, under Listing types in the left panel, such as Real estate agent.
        </p>
      )}
    </SettingView>
  )
}

const PRICE_WORDS = "It has to be a price of at least $0.50, such as 40 or 39.99."

/** "$40 and $15", with "No price" where only one of them has one. */
function feesValue({ saleFeeCents, rentFeeCents, currency, freeProperties }: RealEstateSettings) {
  if (saleFeeCents === null && rentFeeCents === null) return `${freeProperties} free, no price`
  const sign = currencySign(currency)
  const price = (cents: number | null) => (cents === null ? "no price" : `${sign}${priceBox(cents)}`)
  return `${price(saleFeeCents)} and ${price(rentFeeCents)}`
}

function FeesRow({ settings }: Row) {
  const { saleFeeCents, rentFeeCents } = settings.realEstate
  const charges = saleFeeCents !== null || rentFeeCents !== null
  const needsKeys = charges && !settings.about.paymentsReady
  return (
    <MenuViewRow
      id="fees"
      icon={<ReceiptIcon />}
      label="Property fees"
      value={needsKeys ? "Needs Stripe keys" : feesValue(settings.realEstate)}
      empty={!charges}
      missing={needsKeys}
      view={(leave) => <FeesView settings={settings} onLeave={leave} />}
    />
  )
}

function FeesView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const { save } = useSiteSettings()
  const { realEstate } = settings
  const [draft, setDraft] = React.useState(() => ({
    free: String(realEstate.freeProperties),
    sale: priceBox(realEstate.saleFeeCents),
    rent: priceBox(realEstate.rentFeeCents),
    currency: realEstate.currency.toUpperCase(),
  }))
  const boxes = useLeftBoxes<keyof typeof draft>()
  const typed = { free: readFree(draft.free), sale: readPrice(draft.sale), rent: readPrice(draft.rent), currency: readCurrency(draft.currency) }
  const wrong = {
    ...(typed.free === "wrong" ? { free: `It has to be a whole number from 0 to ${FREE_PROPERTIES_MAX}.` } : {}),
    ...(typed.sale === "wrong" ? { sale: PRICE_WORDS } : {}),
    ...(typed.rent === "wrong" ? { rent: PRICE_WORDS } : {}),
    ...(typed.currency === "wrong" ? { currency: "It has to be three letters, such as CAD." } : {}),
  }
  const problems = boxes.shown(wrong)
  const anyWrong = Object.keys(wrong).length > 0
  const { state } = useFormAutoSave({
    // A wrong box never holds the others back: it is left out, and the last good answer stays.
    value: {
      ...(typed.free === "wrong" ? {} : { freeProperties: typed.free }),
      ...(typed.sale === "wrong" ? {} : { saleFeeCents: typed.sale }),
      ...(typed.rent === "wrong" ? {} : { rentFeeCents: typed.rent }),
      ...(typed.currency === "wrong" ? {} : { currency: typed.currency }),
    },
    ready: true,
    save: (answers: Partial<RealEstateSettings>) => save({ realEstate: answers }, () => saveRealEstateSettingsPart(answers)),
    describeError: realEstateRefused,
  })
  const box = (key: keyof typeof draft) => ({
    id: `real-estate-${key}`,
    value: draft[key],
    problem: problems[key],
    onChange: (value: string) => setDraft({ ...draft, [key]: key === "currency" ? value.toUpperCase() : value }),
    onLeave: () => boxes.leave(key),
  })
  const sign = currencySign(draft.currency)
  const charges = typed.sale !== null || typed.rent !== null
  return (
    <SettingView
      title="Property fees"
      state={anyWrong ? { blocked: "A box isn't saved" } : state}
      onLeave={onLeave}
      onSubmit={() => (anyWrong ? boxes.checkAll() : onLeave())}
    >
      <CheckedBox
        {...box("free")}
        name="Free for each listing"
        hint="How many one listing can have up or waiting before the next one costs. Yours never count."
        numeric
      />
      <CheckedBox
        {...box("sale")}
        name="Price, for sale"
        hint={`What one more property for sale costs, for its ${REAL_ESTATE_DAYS.sale} days. Leave it empty and nobody can buy one.`}
        sign={sign}
        numeric
        placeholder="No price"
      />
      <CheckedBox
        {...box("rent")}
        name="Price, for rent"
        hint={`What one more rental costs, for its ${REAL_ESTATE_DAYS.rent} days. Leave it empty and nobody can buy one.`}
        sign={sign}
        numeric
        placeholder="No price"
      />
      <CheckedBox {...box("currency")} name="Currency" hint="Three letters, such as CAD or USD. Both prices are charged in it." max={3} />
      <p className="text-sm text-muted-foreground">
        {charges
          ? settings.about.paymentsReady
            ? "Somebody with no listing pays from their first property, through Post a property."
            : "No price can be charged until your Stripe keys are saved in Settings, Payments. Until then a listing stops at its free properties, and Post a property is off."
          : "With no price, a listing stops at its free properties, and Post a property is off."}
      </p>
    </SettingView>
  )
}

function RateRow({ settings }: Row) {
  const { save } = useSiteSettings()
  const rate = settings.realEstate.mortgageRateBps
  return (
    <TypedRow
      id="payment-rate"
      icon={<PercentIcon />}
      label="Payment rate"
      value={rate === null ? "No estimate" : `${rateBox(rate)}%`}
      empty={rate === null}
      field={{
        name: "Rate for the payment estimate, in percent",
        hint: "A property for sale shows a monthly payment estimate that starts from this yearly rate. A visitor can change it on the page. Leave it empty and no page shows an estimate.",
        saved: rateBox(rate),
        read: (typed) => {
          const bps = readRate(typed)
          return bps === "wrong" ? { wrong: "It has to be a percent from 0.01 to 30, such as 4.79." } : { value: bps }
        },
        placeholder: "No estimate",
        numeric: true,
        onSave: (mortgageRateBps: number | null) => save({ realEstate: { mortgageRateBps } }, () => saveRealEstateSettingsPart({ mortgageRateBps })),
        message: realEstateRefused,
      }}
    />
  )
}

// People

export const PeopleSettingRows = () => <SettingRows>{() => null}</SettingRows>

const peopleRefused = refused("People")

export function PeopleToggles() {
  const { change } = useSiteSettings()
  const persist = (patch: Partial<PeopleSettings>) => void change({ people: patch }, () => savePeopleSettingsPart(patch), peopleRefused)
  return (
    <SettingToggles>
      {({ people }) => (
        <MenuBand storageId="people-page" icon={<UsersIcon />} title="People page">
          <PageRow path="/people" name="People" />
          <PageWordsRow page="people" />
          <MenuChoiceRow
            id="cards"
            icon={<LayoutGridIcon />}
            label="Cards"
            tip="For lists of several roles, such as the home page. A list of one role uses the look picked on that role, under Roles in the left panel."
            value={PERSON_CARD_STYLE_LABELS[people.cardStyle]}
            options={PERSON_CARD_STYLES.map((value) => ({ value, label: PERSON_CARD_STYLE_LABELS[value] }))}
            selected={people.cardStyle}
            onPick={(style) => persist({ cardStyle: readPersonCardStyle(style) })}
          />
          <MenuSwitchRow
            id="suggestions"
            icon={<LightbulbIcon />}
            label="Suggestions"
            tip="Visitors can suggest a person, in the form at /add-person. It also needs the Suggest a person page to be on, in Admin, Pages. What they send waits for you."
            on={people.suggestions}
            onChange={(suggestions) => persist({ suggestions })}
          />
          <MenuSwitchRow
            id="messages"
            icon={<MessageCircleIcon />}
            label="Messages"
            tip="Visitors can message somebody who looks after their own page. The site emails it to them, and nobody sees their address. Each person can turn it off for their own page in their dashboard."
            on={people.messages}
            onChange={(messages) => persist({ messages })}
          />
          <MenuSwitchRow
            id="badges"
            icon={<BadgeCheckIcon />}
            label="Badges"
            tip="People can put a badge on their own website. Somebody who looks after their own page copies it in their dashboard. It links to their page here."
            on={people.badges}
            onChange={(badges) => persist({ badges })}
          />
          <SignUpBoxRow place="people" />
        </MenuBand>
      )}
    </SettingToggles>
  )
}

// City tracker

export const TrackerSettingRows = () => <SettingRows>{() => <TimeZoneRow />}</SettingRows>

const trackerRefused = refused("City tracker")

export function TrackerToggles() {
  const { change, save } = useSiteSettings()
  return (
    <SettingToggles>
      {(settings) => {
        const { tracker, about } = settings
        return (
          <MenuBand storageId="city-tracker-page" icon={<HardHatIcon />} title="City tracker page">
            <PageRow path="/city-tracker" name="City tracker" />
            <PageWordsRow page="city-tracker" />
            <MenuChoiceRow
              id="cards"
              icon={<LayoutGridIcon />}
              label="Cards"
              tip="For lists of several types, such as the City tracker page. A list of one type uses the look picked on that type, under Place types in the left panel."
              value={TRACKER_CARD_STYLE_LABELS[tracker.cardStyle]}
              options={TRACKER_CARD_STYLES.map((value) => ({ value, label: TRACKER_CARD_STYLE_LABELS[value] }))}
              selected={tracker.cardStyle}
              onPick={(style) => {
                const cardStyle = readTrackerCardStyle(style)
                void change({ tracker: { cardStyle } }, () => saveTrackerSettingsPart({ cardStyle }), trackerRefused)
              }}
            />
            <TypedRow
              id="city"
              icon={<Building2Icon />}
              label="City"
              value={tracker.cityName || about.siteName}
              empty={!tracker.cityName}
              field={{
                name: "City",
                hint: "For the heading of a year's page, Toronto in 2026. Empty, it uses the site's name.",
                saved: tracker.cityName,
                read: (typed) => ({ value: typed.trim() }),
                placeholder: about.siteName,
                max: TRACKER_CITY_MAX,
                onSave: (cityName: string) => save({ tracker: { cityName } }, () => saveTrackerSettingsPart({ cityName })),
                message: trackerRefused,
              }}
            />
            <IntroductionsRow settings={settings} />
            <SignUpBoxRow place="tracker" />
          </MenuBand>
        )
      }}
    </SettingToggles>
  )
}

const STARTING_INTROS = TRACKER_SETTING_DEFAULTS.intros

function IntroductionsRow({ settings }: Row) {
  const own = TRACKER_STATUSES.some((status) => settings.tracker.intros[status] !== STARTING_INTROS[status])
  return (
    <MenuViewRow
      id="introductions"
      icon={<TextIcon />}
      label="Introductions"
      value={own ? "Set" : "Starting words"}
      empty={!own}
      view={(leave) => <IntroductionsView settings={settings} onLeave={leave} />}
    />
  )
}

function IntroductionsView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const { save } = useSiteSettings()
  const [draft, setDraft] = React.useState(settings.tracker.intros)
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => {
      const intros = { ...typed }
      for (const status of TRACKER_STATUSES) intros[status] = typed[status].trim() || STARTING_INTROS[status]
      return save({ tracker: { intros } }, () => saveTrackerSettingsPart({ intros }))
    },
    describeError: trackerRefused,
  })
  return (
    <SettingView
      title="Introductions"
      tip="The line under the heading of each of these four pages. Leave one empty and its starting words come back."
      state={state}
      onLeave={onLeave}
    >
      {TRACKER_STATUSES.map((status) => {
        const typed = draft[status].trim()
        return (
          <LimitedField
            key={status}
            id={`tracker-intro-${status}`}
            label={TRACKER_STATUS_PAGES[status].title}
            value={draft[status]}
            max={TRACKER_INTRO_MAX}
            onPutBack={typed && typed !== STARTING_INTROS[status] ? () => setDraft({ ...draft, [status]: STARTING_INTROS[status] }) : undefined}
          >
            <WrappingBox
              id={`tracker-intro-${status}`}
              max={TRACKER_INTRO_MAX}
              placeholder={STARTING_INTROS[status]}
              value={draft[status]}
              onChange={(words) => setDraft({ ...draft, [status]: words })}
            />
          </LimitedField>
        )
      })}
    </SettingView>
  )
}

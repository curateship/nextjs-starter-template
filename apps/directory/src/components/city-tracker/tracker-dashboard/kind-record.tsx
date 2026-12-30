import * as React from "react"
import { AlignLeftIcon, ImageIcon, LayoutGridIcon, LinkIcon, PaletteIcon, TypeIcon, Building2Icon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { RecordFrame } from "@/components/crm/record-frame"
import { ADDRESS_WHY, AddressPartBox, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { AutoSaveWords, RecordMenu, useAutoSave } from "@/components/directory/listings-dashboard/section-parts"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyChip,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
} from "@/components/directory/property-rows"
import { CharacterCount } from "@/components/shared/character-count"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { saveTrackerKind } from "@/lib/api/city-tracker/kinds"
import { getTrackerErrorMessage } from "@/lib/api/city-tracker/places"
import {
  LISTING_TYPE_COLOR_CHIPS,
  LISTING_TYPE_COLOR_LABELS,
  LISTING_TYPE_COLORS,
  readListingTypeColor,
  type ListingTypeColor,
} from "@/lib/directory/listing-types"
import {
  readTrackerCardStyle,
  readTrackerIcon,
  TRACKER_CARD_STYLE_LABELS,
  TRACKER_CARD_STYLES,
  TRACKER_ICON_LABELS,
  TRACKER_ICONS,
  TRACKER_KIND_INTRO_MAX,
  TRACKER_KIND_NAME_MAX,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import { plural } from "@/lib/format/plural"

export function KindColorChip({ color }: { color: ListingTypeColor }) {
  return <PropertyChip className={LISTING_TYPE_COLOR_CHIPS[color]}>{LISTING_TYPE_COLOR_LABELS[color]}</PropertyChip>
}

/** One kind on the right of the City tracker dashboard (task city-tracker/01, Part 5), saving itself. */
export function KindRecord({
  kind,
  actions,
  busy,
  onSaved,
}: {
  kind: TrackerKind
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
  const navigate = useNavigate()
  const [name, setName] = React.useState(kind.name)
  const [pluralName, setPluralName] = React.useState(kind.pluralName)
  const [intro, setIntro] = React.useState(kind.intro)
  const [icon, setIcon] = React.useState(kind.icon)
  const [color, setColor] = React.useState(kind.color)
  const [cardStyle, setCardStyle] = React.useState(kind.cardStyle)
  const [namesOpen, setNamesOpen] = React.useState(false)
  const ready = Boolean(name.trim() && pluralName.trim())

  const auto = useAutoSave({
    value: { name, pluralName, intro, icon, color, cardStyle },
    ready,
    message: getTrackerErrorMessage,
    save: async (next) => {
      await saveTrackerKind(kind.id, next)
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "kind-slug",
    saved: kind.slug,
    save: async (slug) => {
      const saved = await saveTrackerKind(kind.id, { slug })
      onSaved()
      return saved.slug
    },
    message: getTrackerErrorMessage,
  })
  const [addressOpen, setAddressOpen] = React.useState(false)
  const path = `/city-tracker/kind/${address.address}`

  return (
    <RecordFrame
      avatar={<TrackerKindIcon icon={icon} />}
      title={name.trim() || "Untitled kind"}
      line="Kind"
      hideLabel="Hide the kind"
      actions={
        <>
          <RecordPreviewLink word="kind" path={kind.placeCount ? path : null} published />
          <RecordMenu label="Kind menu" actions={actions.map((action) => ({ ...action, disabled: busy }))} />
        </>
      }
      bodyClassName="pt-2"
      body={
        <PropertyRows>
          <PropertyBoxRow
            icon={<TypeIcon />}
            label="Names"
            value={ready ? <PropertyText>{`${name.trim()}, ${pluralName.trim()}`}</PropertyText> : "Missing"}
            tone={ready ? "plain" : "wrong"}
            open={namesOpen}
            onOpenChange={setNamesOpen}
          >
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="kind-name">Name for one</FieldLabel>
                <CharacterCount value={name} max={TRACKER_KIND_NAME_MAX} />
              </div>
              <Input
                id="kind-name"
                value={name}
                maxLength={TRACKER_KIND_NAME_MAX}
                aria-invalid={!name.trim()}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="kind-many" hint="Names the kind's own page.">
                Name for many
              </FieldLabel>
              <Input
                id="kind-many"
                value={pluralName}
                maxLength={TRACKER_KIND_NAME_MAX}
                aria-invalid={!pluralName.trim()}
                onChange={(event) => setPluralName(event.target.value)}
              />
            </div>
          </PropertyBoxRow>
          <PropertyMenuRow
            icon={<ImageIcon />}
            label="Icon"
            value={
              <span className="flex items-center gap-2">
                <TrackerKindIcon icon={icon} className="size-4" />
                {TRACKER_ICON_LABELS[icon]}
              </span>
            }
            options={TRACKER_ICONS.map((each) => ({
              value: each,
              label: (
                <>
                  <TrackerKindIcon icon={each} className="size-4" />
                  {TRACKER_ICON_LABELS[each]}
                </>
              ),
            }))}
            selected={icon}
            onPick={(next) => setIcon(readTrackerIcon(next))}
          />
          <PropertyMenuRow
            icon={<PaletteIcon />}
            label="Colour"
            value={<KindColorChip color={color} />}
            options={LISTING_TYPE_COLORS.map((each) => ({ value: each, label: <KindColorChip color={each} /> }))}
            selected={color}
            onPick={(next) => setColor(readListingTypeColor(next))}
          />
          <PropertyMenuRow
            icon={<LayoutGridIcon />}
            label="Cards"
            value={TRACKER_CARD_STYLE_LABELS[cardStyle]}
            options={TRACKER_CARD_STYLES.map((each) => ({ value: each, label: TRACKER_CARD_STYLE_LABELS[each] }))}
            selected={cardStyle}
            onPick={(next) => setCardStyle(readTrackerCardStyle(next))}
          />
          <PropertyBoxRow
            icon={<AlignLeftIcon />}
            label="Introduction"
            value={intro.trim() ? <PropertyText>{intro.trim()}</PropertyText> : "None"}
            tone={intro.trim() ? "plain" : "empty"}
          >
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="kind-intro" hint="Shown under the heading on the kind's page.">
                  Introduction
                </FieldLabel>
                <CharacterCount value={intro} max={TRACKER_KIND_INTRO_MAX} />
              </div>
              <Textarea
                id="kind-intro"
                className="min-h-28"
                maxLength={TRACKER_KIND_INTRO_MAX}
                value={intro}
                onChange={(event) => setIntro(event.target.value)}
              />
            </div>
          </PropertyBoxRow>
          <PropertyBoxRow
            icon={<LinkIcon />}
            label="Address"
            value={address.problem ? "Not saved" : <PropertyText>{path}</PropertyText>}
            tone={address.problem ? "wrong" : "plain"}
            open={addressOpen}
            onOpenChange={setAddressOpen}
          >
            <AddressPartBox
              part={address}
              title={pluralName}
              hint="The part after /city-tracker/kind/ in its page's address. Old links forward to the new one."
            />
            {kind.placeCount ? null : (
              <p className="text-sm text-muted-foreground">It has a page once a published place is of this kind.</p>
            )}
          </PropertyBoxRow>
          <PropertyButton
            icon={<Building2Icon />}
            label="Places"
            value={kind.placeCount ? `${kind.placeCount.toLocaleString()} ${plural(kind.placeCount, "place", "places")}` : "None yet"}
            tone={kind.placeCount ? "plain" : "empty"}
            onClick={() => void navigate({ to: "/admin/city-tracker", search: { kind: kind.id } })}
          />
        </PropertyRows>
      }
      state={
        <AutoSaveWords
          state={address.saving ? "saving" : auto.state}
          ready={ready && !address.problem}
          why={ready ? ADDRESS_WHY : "Give it both names to save"}
          onFix={() => (ready ? setAddressOpen(true) : setNamesOpen(true))}
        />
      }
    />
  )
}

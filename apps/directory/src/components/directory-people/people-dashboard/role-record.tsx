import * as React from "react"
import { AlignLeftIcon, LayoutGridIcon, LinkIcon, PaletteIcon, ShapesIcon, TypeIcon, UsersIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { RowMenuItem } from "@/components/crm/crm-row"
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
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import { savePeopleRole } from "@/lib/api/directory-people/roles"
import {
  LISTING_TYPE_COLOR_CHIPS,
  LISTING_TYPE_COLOR_LABELS,
  LISTING_TYPE_COLORS,
  readListingTypeColor,
  type ListingTypeColor,
} from "@/lib/directory/listing-types"
import { PERSON_CARD_STYLE_LABELS, PERSON_CARD_STYLES, readPersonCardStyle } from "@/lib/directory-people/person-fields"
import { PERSON_ROLE_INTRO_MAX, PERSON_ROLE_NAME_MAX, type PeopleRole } from "@/lib/directory-people/person-roles"
import { plural } from "@/lib/format/plural"

export function RoleColorChip({ color }: { color: ListingTypeColor }) {
  return <PropertyChip className={LISTING_TYPE_COLOR_CHIPS[color]}>{LISTING_TYPE_COLOR_LABELS[color]}</PropertyChip>
}

/** One role on the right of the People dashboard (task people/01, Part 3), saving itself. */
export function RoleRecord({
  role,
  actions,
  busy,
  onSaved,
}: {
  role: PeopleRole
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
  const navigate = useNavigate()
  const [name, setName] = React.useState(role.name)
  const [pluralName, setPluralName] = React.useState(role.pluralName)
  const [intro, setIntro] = React.useState(role.intro)
  const [color, setColor] = React.useState(role.color)
  const [cardStyle, setCardStyle] = React.useState(role.cardStyle)
  const [namesOpen, setNamesOpen] = React.useState(false)
  const ready = Boolean(name.trim() && pluralName.trim())

  const auto = useAutoSave({
    value: { name, pluralName, intro, color, cardStyle },
    ready,
    message: getPersonErrorMessage,
    save: async (next) => {
      await savePeopleRole(role.id, next)
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "role-slug",
    saved: role.slug,
    save: async (slug) => {
      const saved = await savePeopleRole(role.id, { slug })
      onSaved()
      return saved.slug
    },
    message: getPersonErrorMessage,
  })
  const [addressOpen, setAddressOpen] = React.useState(false)
  const path = `/people/role/${address.address}`

  return (
    <RecordFrame
      avatar={<ShapesIcon aria-hidden />}
      title={name.trim() || "Untitled role"}
      line="Role"
      hideLabel="Hide the role"
      actions={
        <>
          <RecordPreviewLink word="role" path={role.peopleCount ? path : null} published />
          <RecordMenu label="Role menu" actions={actions.map((action) => ({ ...action, disabled: busy }))} />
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
                <FieldLabel htmlFor="role-name">Name for one</FieldLabel>
                <CharacterCount value={name} max={PERSON_ROLE_NAME_MAX} />
              </div>
              <Input
                id="role-name"
                value={name}
                maxLength={PERSON_ROLE_NAME_MAX}
                aria-invalid={!name.trim()}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <FieldLabel htmlFor="role-many" hint="Heads the group on the People page, and names the role's own page.">
                Name for many
              </FieldLabel>
              <Input
                id="role-many"
                value={pluralName}
                maxLength={PERSON_ROLE_NAME_MAX}
                aria-invalid={!pluralName.trim()}
                onChange={(event) => setPluralName(event.target.value)}
              />
            </div>
          </PropertyBoxRow>
          <PropertyMenuRow
            icon={<PaletteIcon />}
            label="Colour"
            value={<RoleColorChip color={color} />}
            options={LISTING_TYPE_COLORS.map((each) => ({ value: each, label: <RoleColorChip color={each} /> }))}
            selected={color}
            onPick={(next) => setColor(readListingTypeColor(next))}
          />
          <PropertyMenuRow
            icon={<LayoutGridIcon />}
            label="Cards"
            value={PERSON_CARD_STYLE_LABELS[cardStyle]}
            options={PERSON_CARD_STYLES.map((each) => ({ value: each, label: PERSON_CARD_STYLE_LABELS[each] }))}
            selected={cardStyle}
            onPick={(next) => setCardStyle(readPersonCardStyle(next))}
          />
          <PropertyBoxRow
            icon={<AlignLeftIcon />}
            label="Introduction"
            value={intro.trim() ? <PropertyText>{intro.trim()}</PropertyText> : "None"}
            tone={intro.trim() ? "plain" : "empty"}
          >
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="role-intro" hint="Shown under the heading on the role's page.">
                  Introduction
                </FieldLabel>
                <CharacterCount value={intro} max={PERSON_ROLE_INTRO_MAX} />
              </div>
              <Textarea
                id="role-intro"
                className="min-h-28"
                maxLength={PERSON_ROLE_INTRO_MAX}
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
              hint="The part after /people/role/ in its page's address. Old links forward to the new one."
            />
            {role.peopleCount ? null : (
              <p className="text-sm text-muted-foreground">It has a page once somebody published holds this role.</p>
            )}
          </PropertyBoxRow>
          <PropertyButton
            icon={<UsersIcon />}
            label="People"
            value={role.peopleCount ? `${role.peopleCount.toLocaleString()} ${plural(role.peopleCount, "person", "people")}` : "Nobody yet"}
            tone={role.peopleCount ? "plain" : "empty"}
            onClick={() => void navigate({ to: "/admin/people", search: { role: role.id } })}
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

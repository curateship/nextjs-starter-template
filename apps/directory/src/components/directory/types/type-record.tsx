import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { AlignLeftIcon, ImageIcon, LayoutGridIcon, PaletteIcon, ShapesIcon, TypeIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { type SiteType, type SiteTypes, writtenOn } from "@/components/directory/types/site-types"
import { COLOR_OPTIONS, ColorChip } from "@/components/directory/types/type-mark"
import { PropertyBoxRow, PropertyButton, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow, TextBox } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { readListingTypeColor } from "@/lib/directory/listing-types"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** One type or role on the right, saving itself. */
export function TypeRecord<Row extends SiteType>({
  types,
  row,
  work,
  actionsOf,
  onSaved,
}: {
  types: SiteTypes<Row>
  row: Row
  work: RecordWork
  /** What can be done to it, the same from its row. */
  actionsOf: (row: Row) => RecordAction[]
  onSaved: () => void
}) {
  const { noun, nameMax, many, icons, cards, counted, page, api } = types
  const navigate = useNavigate()
  const [draft, setDraft] = React.useState(row)
  const change = (patch: Partial<Row>) => setDraft((now) => ({ ...now, ...patch }))
  const [openRow, setOpenRow] = React.useState<"name" | "address" | null>(null)
  const rowState = (each: NonNullable<typeof openRow>) => ({
    open: openRow === each,
    onOpenChange: (open: boolean) => setOpenRow(open ? each : null),
  })
  const named = Boolean(draft.name.trim() && (!many || draft.pluralName?.trim()))
  const auto = useFormAutoSave({
    value: writtenOn(draft),
    ready: named,
    describeError: api.message,
    save: async (next) => {
      await api.save(row.id, next)
      onSaved()
    },
  })
  useOpenForm(work.openForm, row.id, auto.flush)
  const address = useAddressPart({
    id: "type-slug",
    saved: row.slug ?? "",
    save: async (slug) => {
      const saved = await api.save(row.id, { slug } as Partial<Row>)
      onSaved()
      return saved?.slug ?? slug
    },
    message: api.message,
  })
  const title = draft.name.trim() || `Untitled ${noun.one}`
  const count = counted.of(row)
  const type = { onType: (name: string) => change({ name } as Partial<Row>), value: draft.name, maxLength: nameMax, counted: true }

  return (
    <RecordFrame
      avatar={icons?.draw(draft.icon) ?? <ShapesIcon aria-hidden />}
      title={title}
      line={`${capital(noun.one)} · ${count.toLocaleString("en-US")} ${plural(count, counted.one, counted.many)}`}
      hideLabel={`Hide the ${noun.one}`}
      onRename={async (name) => change({ name: name.slice(0, nameMax) } as Partial<Row>)}
      body={
        <RecordDetails storageId={`${types.key}-details`}>
          <PropertyRows>
            {many ? (
              <PropertyBoxRow
                {...rowState("name")}
                icon={<TypeIcon />}
                label="Names"
                value={named ? `${draft.name.trim()}, ${draft.pluralName?.trim()}` : "Missing"}
                tone={named ? "plain" : "wrong"}
              >
                <TextBox name="Name for one" {...type} />
                <TextBox
                  name="Name for many"
                  tip={many.tip}
                  value={draft.pluralName ?? ""}
                  maxLength={nameMax}
                  focus={false}
                  counted
                  onType={(pluralName) => change({ pluralName } as Partial<Row>)}
                />
              </PropertyBoxRow>
            ) : (
              <PropertyTextRow
                {...rowState("name")}
                icon={<TypeIcon />}
                label="Name"
                shown={named ? undefined : "Missing"}
                tone={named ? "plain" : "wrong"}
                {...type}
              />
            )}
            {icons ? (
              <PropertyMenuRow
                icon={<ImageIcon />}
                label="Icon"
                value={<IconChoice types={types} icon={draft.icon} />}
                options={icons.options.map(({ value }) => ({ value, label: <IconChoice types={types} icon={value} /> }))}
                selected={draft.icon ?? ""}
                onPick={(icon) => change({ icon } as Partial<Row>)}
              />
            ) : null}
            <PropertyMenuRow
              icon={<PaletteIcon />}
              label="Colour"
              value={<ColorChip color={draft.color} />}
              options={COLOR_OPTIONS}
              selected={draft.color}
              onPick={(color) => change({ color: readListingTypeColor(color) } as Partial<Row>)}
            />
            {cards ? (
              <PropertyMenuRow
                icon={<LayoutGridIcon />}
                label="Cards"
                value={cards.find((each) => each.value === draft.cardStyle)?.label}
                options={cards}
                selected={draft.cardStyle ?? ""}
                onPick={(cardStyle) => change({ cardStyle } as Partial<Row>)}
              />
            ) : null}
            {types.intro ? (
              <PropertyTextRow
                icon={<AlignLeftIcon />}
                label="Introduction"
                tip={`Shown under the heading on the ${noun.one}'s page.`}
                value={draft.intro ?? ""}
                multiline
                maxLength={types.intro.max}
                counted
                onType={(intro) => change({ intro } as Partial<Row>)}
              />
            ) : null}
            <PropertyButton
              icon={<counted.icon />}
              label={counted.label}
              value={count ? count.toLocaleString("en-US") : "None"}
              tone={count ? "plain" : "empty"}
              onClick={() => void navigate(counted.link(row))}
            />
            {page ? (
              <PageAddressRow
                {...rowState("address")}
                part={address}
                title={draft.pluralName ?? draft.name}
                hint={`The part after ${page.under} in its page's address. Old links forward to the new one.`}
              />
            ) : null}
            <PropertySaveRow
              state={address.saving ? "saving" : auto.state}
              stopped={
                !named
                  ? { words: many ? "Give it both names to save" : "Give it a name to save", fix: () => setOpenRow("name") }
                  : address.problem
                    ? { words: ADDRESS_WHY, fix: () => setOpenRow("address") }
                    : null
              }
            />
          </PropertyRows>
        </RecordDetails>
      }
      footer={
        <RecordFooter
          kind={types.key}
          defaults={page ? ["page", "copy"] : ["copy", "delete"]}
          label={`More for this ${noun.one}`}
          actions={actionsOf({ ...row, name: title, slug: address.address })}
        />
      }
    />
  )
}

/** An icon with its name, in the list that picks one. */
export function IconChoice<Row extends SiteType>({ types: { icons }, icon }: { types: SiteTypes<Row>; icon: Row["icon"] }) {
  if (!icons) return null
  return (
    <span className="flex items-center gap-2 whitespace-nowrap [&_svg]:size-4">
      {icons.draw(icon)}
      {icons.options.find((each) => each.value === icon)?.label}
    </span>
  )
}

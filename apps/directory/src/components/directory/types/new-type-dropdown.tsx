import type { NewSiteType, SiteType, SiteTypes } from "@/components/directory/types/site-types"
import { COLOR_OPTIONS } from "@/components/directory/types/type-mark"
import { IconChoice } from "@/components/directory/types/type-record"
import { NewChoice, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { pluralGuess } from "@/lib/directory-people/person-roles"
import { readListingTypeColor } from "@/lib/directory/listing-types"

/** New type, New role: its names, its icon and its colour. */
export function NewTypeDropdown<Row extends SiteType>({ types, onCreated }: { types: SiteTypes<Row>; onCreated: (id: string) => Promise<void> }) {
  const { noun, nameMax, example, many, icons, api } = types
  /** Follows the name until it is typed in. */
  const manyOf = ({ name, pluralName }: { name: string; pluralName: string | null }) => pluralName ?? pluralGuess(name).slice(0, nameMax)
  return (
    <NewRecord
      noun={noun.one}
      empty={{ name: "", pluralName: null as string | null, icon: icons?.options[0]?.value ?? "", color: "slate" }}
      missing={({ name }) => ({ name: name.trim() ? undefined : `Give the ${noun.one} a name.` })}
      describeError={api.message}
      create={(typed) =>
        api.create({
          name: typed.name.trim(),
          color: readListingTypeColor(typed.color),
          ...(many ? { pluralName: manyOf(typed).trim() } : null),
          ...(icons ? { icon: typed.icon } : null),
        } as NewSiteType<Row>)
      }
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <>
          <NewText form={form} name="name" label={many ? "Name for one" : "Name"} max={nameMax} example={example} autoFocus />
          {many ? (
            <NewText
              form={{ ...form, values: { ...form.values, pluralName: manyOf(form.values) } }}
              name="pluralName"
              label="Name for many"
              hint={many.tip}
              max={nameMax}
              example={many.example}
            />
          ) : null}
          {icons ? (
            <NewChoice
              form={form}
              name="icon"
              label="Icon"
              hint="Drawn on the card of a place with no photo."
              options={icons.options.map(({ value }) => ({ value, label: <IconChoice types={types} icon={value} /> }))}
            />
          ) : null}
          <NewChoice form={form} name="color" label="Colour" options={COLOR_OPTIONS} />
        </>
      )}
    </NewRecord>
  )
}

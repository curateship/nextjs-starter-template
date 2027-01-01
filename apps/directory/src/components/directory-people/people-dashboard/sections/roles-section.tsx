import { UsersIcon } from "lucide-react"

import type { PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import {
  loadPeopleRoleDeleteImpact,
  loadPeopleRoles,
  removePeopleRoles,
  saveNewPeopleRole,
  savePeopleRole,
  savePeopleRoleOrder,
} from "@/lib/api/directory-people/roles"
import { PERSON_CARD_STYLE_LABELS, PERSON_CARD_STYLES } from "@/lib/directory-people/person-fields"
import { PERSON_ROLE_INTRO_MAX, PERSON_ROLE_NAME_MAX, type PeopleRole } from "@/lib/directory-people/person-roles"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { plural } from "@/lib/format/plural"

const ROLES: SiteTypes<PeopleRole> = {
  key: "people-roles",
  title: "Roles",
  noun: { one: "role", many: "roles" },
  nameMax: PERSON_ROLE_NAME_MAX,
  example: "Dentist",
  many: { example: "Dentists", tip: "Heads the group on the People page, and names the role's own page." },
  cards: PERSON_CARD_STYLES.map((value) => ({ value, label: PERSON_CARD_STYLE_LABELS[value] })),
  intro: { max: PERSON_ROLE_INTRO_MAX },
  counted: {
    one: "person",
    many: "people",
    label: "People",
    icon: UsersIcon,
    of: (role) => role.peopleCount,
    link: (role) => ({ to: "/admin/people", search: { tab: ALL_TAB, role: role.id } }),
  },
  page: {
    under: "/people/role/",
    isUp: (role) => role.peopleCount > 0,
    why: "It has a page once somebody published holds this role.",
  },
  goes: (roles) => () => whoLoses(roles.map((role) => role.id)),
  api: {
    load: loadPeopleRoles,
    create: saveNewPeopleRole,
    save: savePeopleRole,
    order: savePeopleRoleOrder,
    remove: async (ids) => {
      await removePeopleRoles(ids)
      return { done: ids, kept: [] }
    },
    message: getPersonErrorMessage,
  },
}

/** Roles, such as Chef and Dentist (task people/01, Part 3). */
export function RolesSection(props: PeopleSectionProps<PeopleRole[]>) {
  return <SiteTypesSection types={ROLES} {...props} />
}

/** Somebody can hold two roles, so who is left with none is read before the question opens. */
async function whoLoses(ids: string[]) {
  const { people, leftWithNone } = await loadPeopleRoleDeleteImpact(ids)
  const one = ids.length === 1
  const pages = one ? "Its page stops opening." : "Their pages stop opening."
  if (!people) return `Nobody has ${one ? "it" : "them"}. ${pages}`
  const loses = `${people.toLocaleString("en-US")} ${plural(people, "person loses", "people lose")} ${one ? "it" : "a role"}, and nobody is deleted.`
  const none = leftWithNone
    ? ` ${leftWithNone.toLocaleString("en-US")} of them ${plural(leftWithNone, "is", "are")} left with no role, and ${plural(leftWithNone, "shows", "show")} under Needs work.`
    : ""
  return `${loses}${none} ${pages}`
}

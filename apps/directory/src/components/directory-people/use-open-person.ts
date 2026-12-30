import { useNavigate } from "@tanstack/react-router"

import type { PersonStatus } from "@/lib/directory-people/person-fields"

/** Opens somebody in the People dashboard, on the tab they are in. */
export function useOpenPerson() {
  const navigate = useNavigate()
  return (id: string, status: PersonStatus) =>
    void navigate({ to: "/admin/people", search: { tab: status === "published" ? undefined : status, open: id } })
}

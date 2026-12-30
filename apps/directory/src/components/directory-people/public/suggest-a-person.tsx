import { Link } from "@tanstack/react-router"
import { UserRoundPlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

/** The way to the form at /add-person, on the People page and each role's (task people/01, Part 52). */
export function SuggestAPerson() {
  return (
    <Button asChild variant="outline">
      <Link to="/add-person">
        <UserRoundPlusIcon /> Suggest a person
      </Link>
    </Button>
  )
}

import { Link } from "@tanstack/react-router"
import { StoreIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"

/** The way on from an empty Saved listings or the business dashboard card (task polish/21, Part 20). */
export function BrowseDirectoryButton() {
  return (
    <CardContent>
      <Button asChild variant="outline" size="sm">
        <Link to="/directory">
          <StoreIcon />
          Browse the directory
        </Link>
      </Button>
    </CardContent>
  )
}

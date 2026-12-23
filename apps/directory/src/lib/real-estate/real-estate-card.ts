import type { Deal } from "@/lib/real-estate/real-estate-fields"
import type { RealEstateKindChip } from "@/lib/real-estate/real-estate-kinds"

/**
 * One property as a card, already in a visitor's words. The Real estate page,
 * a neighbourhood's page, the home page's Properties row and a listing's box
 * all draw this. It lives here because a browser-side file may not import
 * `@/server/*`, not even for a type.
 */
export type PublicRealEstateCard = {
  /** What Compare and Recently viewed remember it by in the browser. */
  id: string
  slug: string
  title: string
  deal: Deal
  kind: RealEstateKindChip | null
  /** "$899,000", "$2,400 a month" or "From $2,100 a month". */
  price: string
  /** "3 bd · 2 ba · 1,450 sq ft", or for a building "3 units free". */
  specs: string
  /** The street with no number when its poster hid the exact address (Part 19). */
  address: string
  /** The neighbourhood's name, or empty. */
  neighbourhood: string
  image: string
  /** A building with units, which draws its own picture when it has no photo. */
  building: boolean
  /** Up for less than seven days (Part 16). */
  isNew: boolean
  /** Its price came down in the last 14 days (Part 30). Never a building. */
  priceReduced: boolean
  /** "Open house Sat", from the next open house it has to come (Part 34). Empty with none. */
  openHouse: string
  /** "1.2 km away", once the visitor picked a place to measure from. */
  distance: string
  /**
   * Featured on the list this card was read for (Parts 42 and 43), which puts
   * it first there with a Featured tag. Only the Real estate page and a
   * neighbourhood's page say so. Every other list leaves it false.
   */
  featured: boolean
}

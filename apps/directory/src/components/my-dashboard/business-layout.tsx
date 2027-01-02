import * as React from "react"
import { Link, Outlet, useNavigate, useRouter } from "@tanstack/react-router"
import {
  BriefcaseBusinessIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  ExternalLinkIcon,
  HouseIcon,
  LayoutDashboardIcon,
  MailIcon,
  MegaphoneIcon,
  PlusIcon,
  StoreIcon,
  TagIcon,
  UsersRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { BrowseDirectoryButton } from "@/components/directory/browse-directory-button"
import { DashboardColumns } from "@/components/my-dashboard/dashboard-menu"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { OwnedListing } from "@/lib/api/directory/claims"
import { confirmFeatured, getFeaturedErrorMessage } from "@/lib/api/directory/featured"
import { businessEntries, pickedListing, showsAll, type BusinessData } from "@/lib/my-dashboard/business"
import { ALL_LISTINGS, BUSINESS_ENTRY_LABELS, BUSINESS_ENTRY_PATHS, type BusinessEntry, type BusinessSearch } from "@/lib/my-dashboard/entries"
import { messagesToAnswer, newApplicants } from "@/lib/my-dashboard/inbox"
import { showErrorToast } from "@/lib/toast/error-toast"

const ICONS: Record<BusinessEntry, LucideIcon> = {
  overview: LayoutDashboardIcon,
  listing: StoreIcon,
  deals: TagIcon,
  events: CalendarIcon,
  jobs: BriefcaseBusinessIcon,
  properties: HouseIcon,
  people: UsersRoundIcon,
  messages: MailIcon,
  promote: MegaphoneIcon,
  help: CircleHelpIcon,
}

type Business = { data: BusinessData; listing: OwnedListing | null; search: BusinessSearch }

/** Exported for the tests, which draw one page with no frame around it. */
export const BusinessContext = React.createContext<Business | null>(null)

/** What the business dashboard loaded, and the listing picked at its top. Null while All listings is picked, and for somebody who only has a page about themselves. */
export function useBusiness(): Business {
  const business = React.useContext(BusinessContext)
  if (!business) throw new Error("This page belongs inside the business dashboard.")
  return business
}

/** The business dashboard's heading, its picker and its left list, around whichever of its pages is open. */
export function BusinessLayout({ data, search, siteName }: { data: BusinessData; search: BusinessSearch; siteName: string }) {
  useStripeReturn(search)
  const listing = pickedListing(data, search)
  const all = showsAll(data, search)
  const person = data.people.pages[0]
  const name = all ? "All listings" : (listing?.title ?? person?.name)

  if (!name) {
    return (
      <Card>
        <CardHeader>
          <CardTitle as="h1">You do not look after any listings yet</CardTitle>
          <CardDescription>
            Find your business in the directory and click &quot;Is this your business?&quot; on its page. Once that is approved, it appears here.
          </CardDescription>
        </CardHeader>
        {data.directoryOn ? <BrowseDirectoryButton /> : null}
      </Card>
    )
  }

  const page = all
    ? null
    : listing
    ? listing.status === "published" && `${listing.siteUrl}/directory/${listing.slug}`
    : person?.onTheSite && `${person.siteUrl}/people/${person.slug}`

  return (
    <BusinessContext.Provider value={{ data, listing, search }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {data.desk.words.title ? <p className="text-sm font-medium wrap-anywhere">{data.desk.words.title}</p> : null}
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
            {data.listings.length > 1 ? (
              <ListingPicker listings={data.listings} picked={listing} directoryOn={data.directoryOn} />
            ) : (
              name
            )}
          </h1>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {data.desk.words.intro || `${all ? "Your businesses" : listing ? "Your business" : "Your page"} on ${siteName}.`}
          </p>
        </div>
        {page ? (
          <Button asChild variant="outline">
            <a href={page}>
              <ExternalLinkIcon />
              See your page
            </a>
          </Button>
        ) : null}
      </div>
      <DashboardColumns
        label="Your business"
        entries={businessEntries(data, listing).map((entry) => ({
          label: BUSINESS_ENTRY_LABELS[entry],
          to: BUSINESS_ENTRY_PATHS[entry],
          search: all ? { listing: ALL_LISTINGS } : listing ? { listing: listing.listingId } : {},
          icon: ICONS[entry],
          count: newAt(data, listing, entry),
        }))}
      >
        <Outlet />
      </DashboardColumns>
    </BusinessContext.Provider>
  )
}

/** What is new on a page, for its number in the left list (task directory/52, Part 36). */
function newAt(data: BusinessData, listing: OwnedListing | null, entry: BusinessEntry) {
  if (entry === "messages") return { of: messagesToAnswer(data.desk.inbox, listing?.listingId ?? null), words: "to answer" }
  if (entry === "jobs" && listing) return { of: [...newApplicants(data.desk.inbox, listing.listingId).values()].reduce((sum, count) => sum + count, 0), words: "new" }
  return undefined
}

/**
 * The name at the top, for an owner with more than one listing. Picking
 * another stays on the same entry. All listings has no page for a listing's
 * own entries, so it opens Overview.
 */
function ListingPicker({ listings, picked, directoryOn }: { listings: OwnedListing[]; picked: OwnedListing | null; directoryOn: boolean }) {
  const name = picked?.title ?? "All listings"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 h-auto max-w-[calc(100%+0.75rem)] justify-start gap-2 text-left text-2xl font-semibold tracking-tight whitespace-normal"
          aria-label={`${name}. Pick another listing`}
        >
          <span className="min-w-0 wrap-anywhere">{name}</span>
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem asChild>
          <Link to={BUSINESS_ENTRY_PATHS.overview} search={{ listing: ALL_LISTINGS }} aria-current={picked ? undefined : "true"}>
            <span className="min-w-0 flex-1 truncate">All listings</span>
            {picked ? null : <CheckIcon />}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {listings.map((listing) => (
          <DropdownMenuItem key={listing.listingId} asChild>
            <Link to="." search={{ listing: listing.listingId }} aria-current={listing === picked ? "true" : undefined}>
              <span className="min-w-0 flex-1 truncate">{listing.title}</span>
              {listing === picked ? <CheckIcon /> : null}
            </Link>
          </DropdownMenuItem>
        ))}
        {directoryOn ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/directory">
                <PlusIcon />
                Add or claim a listing
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Back from Stripe after buying a featured spot, or after backing out of it. */
function useStripeReturn({ featured_session: session, featured_checkout: checkout }: BusinessSearch) {
  const navigate = useNavigate()
  const router = useRouter()
  const handled = React.useRef<string | null>(null)
  const clear = React.useCallback(
    () => void navigate({ to: ".", search: (was: BusinessSearch) => (was.listing ? { listing: was.listing } : {}), replace: true }),
    [navigate]
  )

  React.useEffect(() => {
    if (!session || handled.current === session) return
    handled.current = session
    void confirmFeatured(session)
      .then(async () => {
        await router.invalidate()
        clear()
      })
      .catch((error) => {
        handled.current = null
        showErrorToast(getFeaturedErrorMessage(error))
      })
  }, [clear, router, session])

  React.useEffect(() => {
    if (checkout !== "cancelled") return
    toast.info("Checkout was cancelled. Nothing was charged.")
    clear()
  }, [checkout, clear])
}

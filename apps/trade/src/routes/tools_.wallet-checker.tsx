import { createFileRoute } from "@tanstack/react-router"

import { WalletChecker } from "@/components/free-tools/wallet-checker"
import { PublicPageFrame } from "@/components/shell/public-page-frame"
import { visitorRouteErrorComponent } from "@/components/shell/route-error"
import { loadCurrentUser } from "@/lib/api/auth/auth"
import { requirePageVisible } from "@/lib/api/content/pages"
import { freeToolHead } from "@/lib/free-tools/tool-head"
import { readWalletAddress } from "@/lib/free-tools/wallet-checker"

const PATH = "/tools/wallet-checker"

/**
 * `/tools/wallet-checker`, open without an account.
 *
 * The page arrives unchecked on purpose: a wallet is only checked once a
 * visitor presses Check. Loading it never reaches Hyperliquid, so a search
 * engine crawling the page costs the exchange nothing. `?wallet=` fills the
 * box in, for the header search's "Check this wallet".
 */
export const Route = createFileRoute("/tools_/wallet-checker")({
  validateSearch: (search: Record<string, unknown>): { wallet?: string } => ({
    wallet: typeof search.wallet === "string" ? (readWalletAddress(search.wallet) ?? undefined) : undefined,
  }),
  loader: async ({ parentMatchPromise }) => {
    // The root's branding rides along in this route's own data: when the
    // server draws the page, `head` cannot see the root's loader data yet.
    const [root, , user] = await Promise.all([
      parentMatchPromise,
      requirePageVisible(PATH),
      loadCurrentUser(),
    ])
    return { signedIn: Boolean(user), branding: root.loaderData }
  },
  head: ({ loaderData }) => freeToolHead(PATH, loaderData?.branding),
  component: WalletCheckerRoute,
  errorComponent: visitorRouteErrorComponent(),
})

function WalletCheckerRoute() {
  const { signedIn } = Route.useLoaderData()
  const { wallet } = Route.useSearch()
  return (
    <PublicPageFrame className="place-items-start justify-items-center [&>*]:w-full [&>*]:min-w-0">
      <WalletChecker key={wallet} signedIn={signedIn} wallet={wallet} />
    </PublicPageFrame>
  )
}
